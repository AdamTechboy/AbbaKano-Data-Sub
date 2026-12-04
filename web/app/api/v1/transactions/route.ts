import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { query, toInt } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/transactions?reference=&status=&service=&limit=&offset=
 * Caller's own transaction history (VTU purchases + wallet movements merged).
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const params = req.nextUrl.searchParams;
  const reference = params.get('reference')?.trim();
  const status = params.get('status')?.trim();
  const service = params.get('service')?.trim();
  const limit = Math.min(100, Math.max(1, Number(params.get('limit')) || 25));
  const offset = Math.max(0, Number(params.get('offset')) || 0);

  const conditions: string[] = ['user_id = $1'];
  const values: unknown[] = [auth.subject.id];
  let idx = 2;
  if (reference) {
    conditions.push(`reference = $${idx++}`);
    values.push(reference);
  }
  if (status && ['pending', 'successful', 'failed'].includes(status)) {
    conditions.push(`status = $${idx++}`);
    values.push(status);
  }
  if (service && ['airtime', 'data', 'electricity', 'cable_tv', 'education'].includes(service)) {
    conditions.push(`transaction_type = $${idx++}`);
    values.push(service);
  }

  const res = await query(
    `SELECT id, reference, transaction_type, network_code, recipient, amount_kobo,
            status, status_reason, token, units, serial_number, provider_reference,
            metadata, refunded_at, created_at, completed_at
       FROM vtu_transactions
      WHERE ${conditions.join(' AND ')}
      ORDER BY created_at DESC
      LIMIT $${idx++} OFFSET $${idx++}`,
    [...values, limit, offset]
  );

  return ok({
    transactions: res.rows.map((t) => ({
      id: t.id,
      reference: t.reference,
      type: t.transaction_type,
      network: t.network_code,
      recipient: t.recipient,
      amountKobo: toInt(t.amount_kobo),
      status: t.status,
      statusReason: t.status_reason,
      token: t.token,
      units: t.units,
      serialNumber: t.serial_number,
      providerReference: t.provider_reference,
      metadata: t.metadata ?? {},
      refundedAt: t.refunded_at,
      createdAt: t.created_at,
      completedAt: t.completed_at,
    })),
  });
}
