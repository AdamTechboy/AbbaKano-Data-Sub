import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, queryOne, toInt, withTransaction } from '@/server/database/db';
import { debitWallet, creditWallet } from '@/server/wallet/wallet-service';
import { PlatformAccounts } from '@/server/wallet/ledger';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/admin/withdrawals — withdrawal queue.
 * PATCH /api/v1/admin/withdrawals — approve/reject/mark paid.
 *
 * Approval debits the requester's wallet atomically; rejection frees nothing.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'withdrawals');
  if (isResponse(auth)) return auth.response;

  const status = req.nextUrl.searchParams.get('status');
  const conditions = status && ['pending', 'approved', 'rejected', 'paid', 'cancelled'].includes(status)
    ? 'WHERE wr.status = $1'
    : '';
  const values = status && ['pending', 'approved', 'rejected', 'paid', 'cancelled'].includes(status) ? [status] : [];

  const res = await query(
    `SELECT wr.*, p.full_name AS customer_name, p.phone AS customer_phone, w.balance_kobo
       FROM withdrawal_requests wr
       JOIN profiles p ON p.id = wr.user_id
       LEFT JOIN wallets w ON w.user_id = wr.user_id
      ${conditions}
      ORDER BY wr.created_at DESC LIMIT 200`,
    values
  );

  return ok({
    withdrawals: res.rows.map((r) => ({
      id: r.id,
      customerName: r.customer_name,
      customerPhone: r.customer_phone,
      userId: r.user_id,
      amountKobo: toInt(r.amount_kobo),
      walletBalanceKobo: toInt(r.balance_kobo),
      bankName: r.bank_name,
      accountNumber: r.account_number,
      accountName: r.account_name,
      note: r.note,
      status: r.status,
      reviewedAt: r.reviewed_at,
      payoutReference: r.payout_reference,
      createdAt: r.created_at,
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req, 'withdrawals');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as {
    id?: string;
    action?: 'approve' | 'reject' | 'mark_paid';
    payoutReference?: string;
    note?: string;
  } | null;
  if (!body?.id || !body.action) return fail('VALIDATION_ERROR', 'Provide id and action.', 422);

  const wr = await queryOne<{ id: string; user_id: string; amount_kobo: string; status: string }>(
    `SELECT id, user_id, amount_kobo, status FROM withdrawal_requests WHERE id = $1 FOR UPDATE`,
    [body.id]
  );
  if (!wr) return fail('NOT_FOUND', 'Withdrawal request not found.', 404);

  if (body.action === 'approve') {
    if (wr.status !== 'pending') return fail('CONFLICT', 'Only pending requests can be approved.', 409);
    const debitRef = `WDR-${wr.id.slice(0, 8)}`;
    await withTransaction(async (client) => {
      await debitWallet({
        userId: wr.user_id,
        amountKobo: toInt(wr.amount_kobo),
        reference: debitRef,
        counterAccount: PlatformAccounts.WITHDRAWAL_PAYABLE,
        description: 'Withdrawal approved (funds held for payout)',
        metadata: { withdrawalRequestId: wr.id },
        client,
      });
      await client.query(
        `UPDATE withdrawal_requests SET status = 'approved', reviewed_by = $2, reviewed_at = now(), reviewed_note = $3 WHERE id = $1`,
        [wr.id, auth.subject.user.id, body.note ?? null]
      );
    });
  } else if (body.action === 'reject') {
    if (!['pending', 'approved'].includes(wr.status)) return fail('CONFLICT', 'This request can no longer be rejected.', 409);
    // If it was already approved (wallet debited), credit it back through the ledger.
    if (wr.status === 'approved') {
      const refundRef = `WDRREF-${wr.id.slice(0, 8)}`;
      await withTransaction(async (client) => {
        await creditWallet({
          userId: wr.user_id,
          amountKobo: toInt(wr.amount_kobo),
          reference: refundRef,
          movementType: 'admin_credit',
          counterAccount: PlatformAccounts.WITHDRAWAL_PAYABLE,
          description: 'Withdrawal rejection refund',
          metadata: { withdrawalRequestId: wr.id, rejectedBy: auth.subject.user.id },
          client,
        });
      });
    }
    await query(
      `UPDATE withdrawal_requests SET status = 'rejected', reviewed_by = $2, reviewed_at = now(), reviewed_note = $3 WHERE id = $1`,
      [wr.id, auth.subject.user.id, body.note ?? null]
    );
  } else if (body.action === 'mark_paid') {
    if (wr.status !== 'approved') return fail('CONFLICT', 'Only approved requests can be marked paid.', 409);
    await query(
      `UPDATE withdrawal_requests SET status = 'paid', payout_reference = $2, reviewed_by = $3, reviewed_at = now(), reviewed_note = $4 WHERE id = $1`,
      [wr.id, body.payoutReference ?? null, auth.subject.user.id, body.note ?? null]
    );
  } else {
    return fail('VALIDATION_ERROR', 'action must be approve, reject or mark_paid.', 422);
  }

  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.withdrawal_review',
    entityType: 'withdrawal_request',
    entityId: wr.id,
    metadata: { action: body.action, amountKobo: toInt(wr.amount_kobo), payoutReference: body.payoutReference ?? null },
    req,
  });
  return ok({ message: `Withdrawal ${body.action === 'mark_paid' ? 'marked as paid' : body.action + 'ed'}.` });
}
