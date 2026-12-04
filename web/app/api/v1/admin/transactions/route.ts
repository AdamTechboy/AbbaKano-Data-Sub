import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, queryOne, toInt, withTransaction } from '@/server/database/db';
import { creditWallet } from '@/server/wallet/wallet-service';
import { PlatformAccounts } from '@/server/wallet/ledger';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/admin/transactions — searchable, filterable transaction list
 * with provider responses for reconciliation and support.
 * PATCH /api/v1/admin/transactions — authorised manual refund.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'transactions');
  if (isResponse(auth)) return auth.response;

  const params = req.nextUrl.searchParams;
  const reference = params.get('reference')?.trim();
  const status = params.get('status')?.trim();
  const service = params.get('service')?.trim();
  const limit = Math.min(200, Math.max(1, Number(params.get('limit')) || 50));
  const offset = Math.max(0, Number(params.get('offset')) || 0);

  const conditions: string[] = ['1=1'];
  const values: unknown[] = [];
  let idx = 1;
  if (reference) {
    conditions.push(`(t.reference ILIKE $${idx} OR t.provider_reference ILIKE $${idx})`);
    values.push(`%${reference}%`);
    idx++;
  }
  if (status && ['pending', 'successful', 'failed'].includes(status)) {
    conditions.push(`t.status = $${idx++}`);
    values.push(status);
  }
  if (service && ['airtime', 'data', 'electricity', 'cable_tv', 'education'].includes(service)) {
    conditions.push(`t.transaction_type = $${idx++}`);
    values.push(service);
  }

  const res = await query(
    `SELECT t.*, p.full_name AS customer_name, p.phone AS customer_phone
       FROM vtu_transactions t
       JOIN profiles p ON p.id = t.user_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY t.created_at DESC
      LIMIT $${idx++} OFFSET $${idx++}`,
    [...values, limit, offset]
  );

  return ok({
    transactions: res.rows.map((t) => ({
      id: t.id,
      reference: t.reference,
      type: t.transaction_type,
      customerName: t.customer_name,
      customerPhone: t.customer_phone,
      recipient: t.recipient,
      amountKobo: toInt(t.amount_kobo),
      status: t.status,
      statusReason: t.status_reason,
      providerCode: t.provider_code,
      providerReference: t.provider_reference,
      providerResponse: t.provider_response,
      refundedAt: t.refunded_at,
      createdAt: t.created_at,
      completedAt: t.completed_at,
    })),
  });
}

/**
 * PATCH — authorised manual refund for a transaction that charged the wallet
 * but definitively failed at the provider. Runs exactly once (guarded).
 */
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req, 'transactions');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as { reference?: string; reason?: string } | null;
  if (!body?.reference) return fail('VALIDATION_ERROR', 'A transaction reference is required.', 422);

  const tx = await queryOne<{ id: string; user_id: string; amount_kobo: string; status: string; refunded_at: string | null; refund_reference: string | null }>(
    `SELECT id, user_id, amount_kobo, status, refunded_at, refund_reference
       FROM vtu_transactions WHERE reference = $1`,
    [body.reference]
  );
  if (!tx) return fail('NOT_FOUND', 'Transaction not found.', 404);
  if (tx.refunded_at) return fail('CONFLICT', 'This transaction has already been refunded.', 409);
  if (tx.status !== 'failed') {
    return fail(
      'CONFLICT',
      'Only failed transactions can be manually refunded. Pending transactions must be reconciled against the provider first.',
      409
    );
  }

  const refundRef = `ADMREFUND-${tx.id.slice(0, 8)}`;
  await withTransaction(async (client) => {
    await creditWallet({
      userId: tx.user_id,
      amountKobo: toInt(tx.amount_kobo),
      reference: refundRef,
      movementType: 'refund',
      counterAccount: PlatformAccounts.PROVIDER_PAYABLE,
      description: `Administrative refund for ${body.reference}`,
      metadata: { vtuTransactionId: tx.id, approvedBy: auth.subject.user.id, reason: body.reason ?? null },
      client,
    });
    await client.query(
      `UPDATE vtu_transactions SET refunded_at = now(), refund_reference = $2, updated_at = now() WHERE id = $1`,
      [tx.id, refundRef]
    );
  });

  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.refund',
    entityType: 'vtu_transaction',
    entityId: tx.id,
    metadata: { amountKobo: toInt(tx.amount_kobo), reason: body.reason ?? null },
    req,
  });
  return ok({ message: 'Refund credited to the customer wallet.' });
}
