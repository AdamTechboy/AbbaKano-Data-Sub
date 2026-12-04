import { PoolClient } from 'pg';
import { queryOne, query, withTransaction } from '@/server/database/db';
import { debitWallet, creditWallet, newReference, InsufficientFundsError, getWallet } from '@/server/wallet/wallet-service';
import { PlatformAccounts } from '@/server/wallet/ledger';
import { getVtuProvider } from '@/server/providers/registry';
import { resolveItemPrice } from '@/server/services/pricing';
import { findDataPlan, findProduct, isFeatureEnabled } from '@/server/services/catalog';
import { verifyPinOrThrow } from '@/server/security/pin';
import { writeAudit } from '@/server/security/audit';
import { processCommissionsForTransaction } from '@/server/commissions/engine';
import { processFirstTransactionReward } from '@/server/referrals/engine';
import { toInt } from '@/server/database/db';

/**
 * Purchase orchestrator — the ONLY path that creates VTU transactions.
 *
 * Flow (Section 10 of the platform rules):
 *   1. Verify the transaction PIN (lockout enforced).
 *   2. Load the catalog item and compute the price ON THE BACKEND.
 *   3. Reserve funds atomically: transaction row (status=pending) + wallet debit
 *      + balanced ledger entries — all in ONE database transaction.
 *   4. Call the provider adapter OUTSIDE the DB transaction.
 *   5. Apply the authoritative provider result:
 *        successful → mark successful, run commissions + referral engines
 *        failed     → mark failed and refund EXACTLY ONCE
 *        pending    → KEEP pending (never guess success); cron reconciles
 *   6. Everything is audit-logged.
 */

export type ServiceType = 'airtime' | 'data' | 'electricity' | 'cable_tv' | 'education';

export interface PurchaseRequest {
  userId: string;
  serviceType: ServiceType;
  pin: string;
  idempotencyKey: string;
  req: Parameters<typeof writeAudit>[0]['req'];
  /** airtime */ network?: string; amountNaira?: number; phone?: string;
  /** data */ planCode?: string;
  /** electricity */ disco?: string; meterNumber?: string; meterType?: 'prepaid' | 'postpaid';
  /** cable */ provider?: string; packageCode?: string; smartcardNumber?: string;
  /** education */ examBody?: string; quantity?: number;
}

export interface PurchaseReceipt {
  reference: string;
  status: 'successful' | 'failed' | 'pending';
  message: string;
  amountNaira: number;
  balanceKobo: number;
  token?: string;
  units?: string;
  serialNumber?: string;
  receipt?: {
    productName: string;
    recipient: string;
    createdAt: string;
    providerReference?: string;
  };
}

export class PurchaseError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export async function executePurchase(req: PurchaseRequest): Promise<PurchaseReceipt> {
  await verifyPinOrThrow(req.userId, req.pin);

  const enabled = await isFeatureEnabled('maintenance_mode', false);
  if (enabled) {
    throw new PurchaseError('PROVIDER_ERROR', 'Purchases are temporarily paused for maintenance. Please try again shortly.');
  }

  // ── Resolve catalog item + backend-computed price ───────────────────────────
  const ctx = await resolveCatalogItem(req);
  const wallet = await getWallet(req.userId);
  if (!wallet) throw new PurchaseError('INTERNAL_ERROR', 'Wallet not found for this account.');

  const agentLevelRes = await query<{ agent_level_id: string | null }>(
    `SELECT agent_level_id FROM agent_profiles WHERE user_id = $1 AND status = 'approved' LIMIT 1`,
    [req.userId]
  );
  const agentLevelId = agentLevelRes.rows[0]?.agent_level_id ?? null;

  const priced = await resolveItemPrice(null, ctx.item, { userId: req.userId, agentLevelId });
  const priceKobo = priced.priceKobo;
  if (priceKobo <= 0) throw new PurchaseError('VALIDATION_ERROR', 'This product is not currently priced for sale. Contact support.');

  // ── Reserve funds atomically ──────────────────────────────────────────────────────
  const reference = newReference('ABK');
  let transactionId: string;

  try {
    transactionId = await withTransaction(async (client) => {
      const insertRes = await client.query<{ id: string }>(
        `INSERT INTO vtu_transactions
           (user_id, wallet_id, reference, transaction_type, product_id, data_plan_id,
            network_code, recipient, amount_kobo, status, metadata, pricing_rule_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending', $10, $11)
         RETURNING id`,
        [
          req.userId,
          wallet.id,
          reference,
          req.serviceType,
          ctx.productId,
          ctx.dataPlanId,
          ctx.networkCode,
          ctx.recipient,
          priceKobo,
          JSON.stringify(ctx.metadata),
          priced.appliedRuleId,
        ]
      );
      await debitWallet({
        userId: req.userId,
        amountKobo: priceKobo,
        reference,
        counterAccount: PlatformAccounts.PROVIDER_PAYABLE,
        description: ctx.description,
        metadata: { serviceType: req.serviceType },
        client,
      });
      await writeAudit({
        actorUserId: req.userId,
        action: 'purchase.create',
        entityType: 'vtu_transaction',
        entityId: insertRes.rows[0].id,
        metadata: { serviceType: req.serviceType, amountKobo: priceKobo, priceBasis: priced.basis },
        req: req.req,
        client,
      });
      return insertRes.rows[0].id;
    });
  } catch (err) {
    if (err instanceof InsufficientFundsError) {
      throw new PurchaseError('INSUFFICIENT_FUNDS', 'Your wallet balance is not enough for this purchase. Fund your wallet and try again.');
    }
    if (err instanceof Error && err.message.includes('duplicate key')) {
      throw new PurchaseError('CONFLICT', 'A transaction with this reference already exists. Please retry with a new request.');
    }
    throw err;
  }

  // ── Call provider adapter (outside the DB transaction) ─────────────────────
  const provider = getVtuProvider();
  let providerResult;
  try {
    providerResult = await dispatchToProvider(req, ctx, reference, priceKobo);
  } catch (err) {
    // Provider unreachable → funds stay reserved and status stays pending.
    // The reconcile cron (or an admin) resolves it; we NEVER auto-succeed.
    const reason = err instanceof Error ? err.message : 'provider_unreachable';
    await query(
      `UPDATE vtu_transactions SET status_reason = $2, provider_request = COALESCE(provider_request, '{}'::jsonb) || $3::jsonb, updated_at = now()
        WHERE id = $1`,
      [transactionId, `provider_unreachable: ${reason}`.slice(0, 300), JSON.stringify({ error: reason })]
    );
    await writeAudit({
      actorUserId: req.userId,
      action: 'purchase.pending',
      entityType: 'vtu_transaction',
      entityId: transactionId,
      metadata: { reason },
      req: req.req,
    });
    return {
      reference,
      status: 'pending',
      message: 'Your transaction is being processed. Check your history for status updates.',
      amountNaira: priceKobo / 100,
      balanceKobo: await currentBalanceKobo(req.userId),
    };
  }

  // ── Apply the authoritative provider result ────────────────────────────────────
  if (providerResult.status === 'successful') {
    const balanceAfter = await finalizeSuccessful(transactionId, reference, req, providerResult, ctx, priceKobo);
    return {
      reference,
      status: 'successful',
      message: 'Transaction successful.',
      amountNaira: priceKobo / 100,
      balanceKobo: balanceAfter,
      token: providerResult.token,
      units: providerResult.units,
      serialNumber: providerResult.serialNumber,
      receipt: {
        productName: ctx.item.name,
        recipient: ctx.recipient,
        createdAt: new Date().toISOString(),
        providerReference: providerResult.providerReference,
      },
    };
  }

  if (providerResult.status === 'failed') {
    const balanceAfter = await finalizeFailed(transactionId, reference, req, providerResult.message || 'Purchase failed', priceKobo);
    throw new PurchaseErrorWithRefund('TRANSACTION_FAILED', providerResult.message || 'Purchase failed. Your wallet has been refunded.', balanceAfter, reference);
  }

  // pending → stays pending, no false success.
  await query(
    `UPDATE vtu_transactions
        SET status = 'pending', provider_code = $2, provider_reference = $3,
            provider_response = $4, status_reason = $5, updated_at = now()
      WHERE id = $1`,
    [
      transactionId,
      provider.code,
      providerResult.providerReference ?? null,
      JSON.stringify(providerResult.raw ?? {}),
      (providerResult.message || 'awaiting_provider_confirmation').slice(0, 300),
    ]
  );
  return {
    reference,
    status: 'pending',
    message: 'Your transaction is processing. It will update automatically once confirmed.',
    amountNaira: priceKobo / 100,
    balanceKobo: await currentBalanceKobo(req.userId),
  };
}

export class PurchaseErrorWithRefund extends PurchaseError {
  balanceKobo: number;
  reference: string;
  constructor(code: string, message: string, balanceKobo: number, reference: string) {
    super(code, message);
    this.balanceKobo = balanceKobo;
    this.reference = reference;
  }
}

// ── helpers ────────────────────────────────────────────────────────────────────────────────────

interface CatalogContext {
  item: { kind: 'data_plan' | 'product'; id: string; name: string; costPriceKobo: number; retailPriceKobo: number; productId?: string | null; serviceType: string };
  productId: string | null;
  dataPlanId: string | null;
  networkCode: string | null;
  recipient: string;
  description: string;
  metadata: Record<string, unknown>;
}

async function resolveCatalogItem(req: PurchaseRequest): Promise<CatalogContext> {
  switch (req.serviceType) {
    case 'airtime': {
      if (!req.network || !req.phone || !req.amountNaira) throw new PurchaseError('VALIDATION_ERROR', 'Network, phone number and amount are required.');
      const product = await findProduct('airtime', req.network.toUpperCase());
      if (!product) throw new PurchaseError('NOT_FOUND', 'This network is currently unavailable.');
      const min = product.min_amount_kobo ?? 5000;
      const max = product.max_amount_kobo ?? 1_000_000;
      const amountKobo = req.amountNaira * 100;
      if (amountKobo < min || amountKobo > max) {
        throw new PurchaseError('VALIDATION_ERROR', `Airtime amount must be between ₦${min / 100} and ₦${max / 100}.`);
      }
      return {
        item: { kind: 'product', id: product.id, name: `${product.name} airtime`, costPriceKobo: product.cost_price_kobo, retailPriceKobo: product.retail_price_kobo, productId: product.id, serviceType: 'airtime' },
        productId: product.id,
        dataPlanId: null,
        networkCode: req.network.toUpperCase(),
        recipient: req.phone,
        description: `${product.name} airtime for ${req.phone}`,
        metadata: { amountNaira: req.amountNaira, meterType: null },
      };
    }
    case 'data': {
      if (!req.planCode || !req.phone) throw new PurchaseError('VALIDATION_ERROR', 'Data plan and phone number are required.');
      const plan = await findDataPlan(req.planCode);
      if (!plan) throw new PurchaseError('NOT_FOUND', 'This data plan is currently unavailable.');
      return {
        item: { kind: 'data_plan', id: plan.id, name: plan.name, costPriceKobo: plan.cost_price_kobo, retailPriceKobo: plan.retail_price_kobo, productId: null, serviceType: 'data' },
        productId: null,
        dataPlanId: plan.id,
        networkCode: plan.network_code,
        recipient: req.phone,
        description: `${plan.name} for ${req.phone}`,
        metadata: { planCode: plan.plan_code, volumeMb: plan.volume_mb, validityDays: plan.validity_days },
      };
    }
    case 'electricity': {
      if (!req.disco || !req.meterNumber || !req.amountNaira || !req.phone) throw new PurchaseError('VALIDATION_ERROR', 'Electricity provider, meter number, phone and amount are required.');
      const product = await findProduct('electricity', req.disco);
      if (!product) throw new PurchaseError('NOT_FOUND', 'This electricity provider is currently unavailable.');
      const amountKobo = req.amountNaira * 100;
      const min = product.min_amount_kobo ?? 100_000;
      if (amountKobo < min) throw new PurchaseError('VALIDATION_ERROR', `Minimum electricity amount is ₦${min / 100}.`);
      return {
        item: { kind: 'product', id: product.id, name: product.name, costPriceKobo: product.cost_price_kobo, retailPriceKobo: product.retail_price_kobo, productId: product.id, serviceType: 'electricity' },
        productId: product.id,
        dataPlanId: null,
        networkCode: null,
        recipient: req.meterNumber,
        description: `${product.name} electricity for meter ${req.meterNumber}`,
        metadata: { disco: req.disco, meterNumber: req.meterNumber, meterType: req.meterType || 'prepaid', customerPhone: req.phone, amountNaira: req.amountNaira },
      };
    }
    case 'cable_tv': {
      if (!req.provider || !req.packageCode || !req.smartcardNumber || !req.phone) throw new PurchaseError('VALIDATION_ERROR', 'TV provider, package, smartcard number and phone are required.');
      const product = await findProduct('cable_tv', req.packageCode);
      if (!product || (product.metadata && product.metadata.provider && String(product.metadata.provider).toLowerCase() !== req.provider.toLowerCase())) {
        throw new PurchaseError('NOT_FOUND', 'This TV package is currently unavailable.');
      }
      return {
        item: { kind: 'product', id: product.id, name: product.name, costPriceKobo: product.cost_price_kobo, retailPriceKobo: product.retail_price_kobo, productId: product.id, serviceType: 'cable_tv' },
        productId: product.id,
        dataPlanId: null,
        networkCode: null,
        recipient: req.smartcardNumber,
        description: `${product.name} for smartcard ${req.smartcardNumber}`,
        metadata: { provider: req.provider, packageCode: req.packageCode, smartcardNumber: req.smartcardNumber, customerPhone: req.phone },
      };
    }
    case 'education': {
      if (!req.examBody || !req.phone) throw new PurchaseError('VALIDATION_ERROR', 'Exam body and phone number are required.');
      const product = await findProduct('education', req.examBody.toUpperCase());
      if (!product) throw new PurchaseError('NOT_FOUND', 'This exam product is currently unavailable.');
      const quantity = req.quantity ?? 1;
      return {
        item: {
          kind: 'product', id: product.id, name: product.name,
          costPriceKobo: product.cost_price_kobo * quantity,
          retailPriceKobo: product.retail_price_kobo * quantity,
          productId: product.id, serviceType: 'education',
        },
        productId: product.id,
        dataPlanId: null,
        networkCode: null,
        recipient: req.phone,
        description: `${product.name} × ${quantity}`,
        metadata: { examBody: req.examBody, quantity, customerPhone: req.phone },
      };
    }
    default:
      throw new PurchaseError('VALIDATION_ERROR', 'Unsupported service.');
  }
}

async function dispatchToProvider(
  req: PurchaseRequest,
  ctx: CatalogContext,
  reference: string,
  priceKobo: number
) {
  const provider = getVtuProvider();
  const base = {
    serviceType: req.serviceType,
    reference,
    amountKobo: priceKobo,
    payload: buildProviderPayload(req, ctx, reference),
  } as const;
  switch (req.serviceType) {
    case 'airtime': return provider.purchaseAirtime(base);
    case 'data': return provider.purchaseData(base);
    case 'electricity': return provider.purchaseElectricity(base);
    case 'cable_tv': return provider.purchaseCableTv(base);
    case 'education': return provider.purchaseEducation(base);
  }
}

function buildProviderPayload(req: PurchaseRequest, ctx: CatalogContext, reference: string): Record<string, unknown> {
  return {
    reference,
    serviceType: req.serviceType,
    network: ctx.networkCode,
    recipient: ctx.recipient,
    metadata: ctx.metadata,
  };
}

async function finalizeSuccessful(
  transactionId: string,
  txReference: string,
  req: PurchaseRequest,
  providerResult: { providerReference?: string; token?: string; units?: string; serialNumber?: string; raw?: Record<string, unknown> },
  ctx: CatalogContext,
  priceKobo: number
): Promise<number> {
  return withTransaction(async (client) => {
    const updateRes = await client.query<{ id: string }>(
      `UPDATE vtu_transactions
          SET status = 'successful', provider_code = $2, provider_reference = $3,
              provider_response = $4, token = $5, units = $6, serial_number = $7,
              completed_at = now(), updated_at = now()
        WHERE id = $1 AND status IN ('pending')
        RETURNING id`,
      [
        transactionId,
        getVtuProvider().code,
        providerResult.providerReference ?? null,
        JSON.stringify(providerResult.raw ?? {}),
        providerResult.token ?? null,
        providerResult.units ?? null,
        providerResult.serialNumber ?? null,
      ]
    );
    if (!updateRes.rows[0]) return currentBalanceKoboIn(client, req.userId);

    const txRow = await client.query<{ id: string; reference: string; user_id: string; transaction_type: string; product_id: string | null; amount_kobo: string }>(
      `SELECT id, reference, user_id, transaction_type, product_id, amount_kobo FROM vtu_transactions WHERE id = $1`,
      [transactionId]
    );
    const tx = txRow.rows[0];

    await processCommissionsForTransaction(client, tx);
    await processFirstTransactionReward(client, tx);

    await writeAudit({
      actorUserId: req.userId,
      action: 'purchase.success',
      entityType: 'vtu_transaction',
      entityId: transactionId,
      metadata: { providerReference: providerResult.providerReference, amountKobo: priceKobo },
      req: req.req,
      client,
    });
    return currentBalanceKoboIn(client, req.userId);
  });
}

async function finalizeFailed(
  transactionId: string,
  txReference: string,
  req: PurchaseRequest,
  reason: string,
  priceKobo: number
): Promise<number> {
  return withTransaction(async (client) => {
    // Mark failed FIRST (guarded to run exactly once), then refund once.
    const updateRes = await client.query<{ id: string }>(
      `UPDATE vtu_transactions
          SET status = 'failed', status_reason = $2, failed_at = now(), updated_at = now()
        WHERE id = $1 AND status = 'pending'
        RETURNING id`,
      [transactionId, reason.slice(0, 300)]
    );
    if (!updateRes.rows[0]) {
      return currentBalanceKoboIn(client, req.userId); // already final
    }

    await creditWallet({
      userId: req.userId,
      amountKobo: priceKobo,
      reference: `REFUND-${txReference}`,
      movementType: 'refund',
      counterAccount: PlatformAccounts.PROVIDER_PAYABLE,
      description: `Refund for failed transaction ${txReference}`,
      metadata: { vtuTransactionId: transactionId },
      client,
    });
    await client.query(
      `UPDATE vtu_transactions SET refunded_at = now(), refund_reference = $2 WHERE id = $1`,
      [transactionId, `REFUND-${txReference}`]
    );
    await writeAudit({
      actorUserId: req.userId,
      action: 'purchase.refund',
      entityType: 'vtu_transaction',
      entityId: transactionId,
      metadata: { reason, amountKobo: priceKobo },
      req: req.req,
      client,
    });
    return currentBalanceKoboIn(client, req.userId);
  });
}

async function currentBalanceKobo(userId: string): Promise<number> {
  const wallet = await getWallet(userId);
  return toInt(wallet?.balance_kobo ?? 0);
}

async function currentBalanceKoboIn(client: PoolClient, userId: string): Promise<number> {
  const res = await client.query<{ balance_kobo: string }>(
    `SELECT balance_kobo FROM wallets WHERE user_id = $1`,
    [userId]
  );
  return toInt(res.rows[0]?.balance_kobo ?? 0);
}
