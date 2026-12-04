import { PoolClient } from 'pg';
import { creditWallet } from '@/server/wallet/wallet-service';
import { PlatformAccounts } from '@/server/wallet/ledger';

/**
 * Commission engine.
 *
 * Rules live in commission_rules (admin-configured). Eligibility:
 *  - the transaction is SUCCESSFUL (engine is only invoked then),
 *  - buyer rules apply only when the buyer holds an approved agent profile,
 *  - parent rules apply only when the buyer has a live parent agent,
 *  - product/service/level scoping per rule columns.
 *
 * Duplicate protection: UNIQUE (vtu_transaction_id, beneficiary_user_id,
 * rule_id) — a retried settlement can never pay twice. Reversal links a new
 * negative entry to the original via reversal_of.
 */

export interface CommissionRuleRow {
  id: string;
  name: string;
  applies_to: 'buyer_agent' | 'parent_agent';
  calc_type: 'fixed' | 'percentage';
  value: string | number;
  settlement_mode: 'instant' | 'manual_approval';
  product_id: string | null;
  service_type: string | null;
  agent_level_id: string | null;
}

export interface CommissionContext {
  buyerUserId: string;
  buyerAgentProfile: { status: string; levelId: string; parentAgentUserId: string | null } | null;
  serviceType: string;
  productId: string | null;
  transactionAmountKobo: number;
  transactionReference: string;
}

/** Pure calculation helpers (unit-tested in tests/commission.test.ts). */
export function isRuleEligible(
  rule: Pick<CommissionRuleRow, 'product_id' | 'service_type' | 'agent_level_id' | 'applies_to'>,
  ctx: CommissionContext
): boolean {
  if (rule.product_id && rule.product_id !== ctx.productId) return false;
  if (rule.service_type && rule.service_type !== ctx.serviceType) return false;
  if (rule.applies_to === 'buyer_agent') {
    if (!ctx.buyerAgentProfile || ctx.buyerAgentProfile.status !== 'approved') return false;
    if (rule.agent_level_id && rule.agent_level_id !== ctx.buyerAgentProfile.levelId) return false;
  }
  if (rule.applies_to === 'parent_agent') {
    if (!ctx.buyerAgentProfile?.parentAgentUserId) return false;
  }
  return true;
}

export function calculateCommissionAmount(
  rule: Pick<CommissionRuleRow, 'calc_type' | 'value'>,
  transactionAmountKobo: number
): number {
  const amount = Math.max(0, Math.round(transactionAmountKobo));
  if (rule.calc_type === 'fixed') {
    return Math.max(0, Math.round(Number(rule.value)));
  }
  const pct = Number(rule.value);
  if (!Number.isFinite(pct) || pct <= 0) return 0;
  return Math.floor((amount * pct) / 100);
}

async function loadRules(client: PoolClient): Promise<CommissionRuleRow[]> {
  const res = await client.query<CommissionRuleRow>(
    `SELECT id, name, applies_to, calc_type, value, settlement_mode, product_id, service_type, agent_level_id
       FROM commission_rules
      WHERE is_active = true`
  );
  return res.rows;
}

/** Creates commission entries for a successful transaction. Returns count settled instantly. */
export async function processCommissionsForTransaction(
  client: PoolClient,
  tx: { id: string; reference: string; user_id: string; transaction_type: string; product_id: string | null; amount_kobo: string | number }
): Promise<{ created: number; instantCredited: number }> {
  const buyerProfileRes = await client.query<{ status: string; agent_level_id: string; parent_agent_user_id: string | null }>(
    `SELECT ap.status, ap.agent_level_id, parent.user_id AS parent_agent_user_id
       FROM agent_profiles ap
       LEFT JOIN agent_profiles parent ON parent.id = ap.parent_agent_id
      WHERE ap.user_id = $1
      LIMIT 1`,
    [tx.user_id]
  );
  const buyerAgentProfile = buyerProfileRes.rows[0]
    ? {
        status: buyerProfileRes.rows[0].status,
        levelId: buyerProfileRes.rows[0].agent_level_id,
        parentAgentUserId: buyerProfileRes.rows[0].parent_agent_user_id,
      }
    : null;

  const ctx: CommissionContext = {
    buyerUserId: tx.user_id,
    buyerAgentProfile,
    serviceType: tx.transaction_type,
    productId: tx.product_id,
    transactionAmountKobo: Number(tx.amount_kobo),
    transactionReference: tx.reference,
  };

  const rules = await loadRules(client);
  let created = 0;
  let instantCredited = 0;

  for (const rule of rules) {
    if (!isRuleEligible(rule, ctx)) continue;
    const amount = calculateCommissionAmount(rule, ctx.transactionAmountKobo);
    if (amount <= 0) continue;

    const beneficiary =
      rule.applies_to === 'buyer_agent' ? ctx.buyerUserId : ctx.buyerAgentProfile!.parentAgentUserId!;
    if (!beneficiary) continue;

    // ON CONFLICT guarantees one entry per (transaction, beneficiary, rule).
    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO commission_entries
         (rule_id, beneficiary_user_id, vtu_transaction_id, amount_kobo, status, source)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (vtu_transaction_id, beneficiary_user_id, rule_id) DO NOTHING
       RETURNING id`,
      [
        rule.id,
        beneficiary,
        tx.id,
        amount,
        rule.settlement_mode === 'instant' ? 'settled' : 'pending',
        'transaction',
      ]
    );
    if (!insertRes.rows[0]) continue; // duplicate — already paid for this tx
    created += 1;

    if (rule.settlement_mode === 'instant') {
      await creditWallet({
        userId: beneficiary,
        amountKobo: amount,
        reference: `COMM-${tx.reference}-${rule.id.slice(0, 8)}`,
        movementType: 'commission',
        counterAccount: PlatformAccounts.COMMISSION_PAYABLE,
        description: `Agent commission for ${tx.reference}`,
        metadata: { commissionEntryId: insertRes.rows[0].id, ruleId: rule.id },
        client,
      });
      await client.query(
        `UPDATE commission_entries SET settled_at = now() WHERE id = $1`,
        [insertRes.rows[0].id]
      );
      instantCredited += 1;
    }
  }

  return { created, instantCredited };
}
