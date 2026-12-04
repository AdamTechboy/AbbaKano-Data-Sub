import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { queryOne, toInt } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/** GET /api/v1/transactions/[reference] — full receipt for the owner. */
export async function GET(req: NextRequest, { params }: { params: { reference: string } }) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const row = await queryOne(
    `SELECT id, reference, transaction_type, network_code, recipient, amount_kobo, status,
            status_reason, token, units, serial_number, provider_reference, metadata,
            refunded_at, refund_reference, created_at, completed_at, user_id
       FROM vtu_transactions WHERE reference = $1 LIMIT 1`,
    [params.reference]
  );
  if (!row || row.user_id !== auth.subject.id) {
    return fail('NOT_FOUND', 'Transaction not found.', 404);
  }

  return ok({
    transaction: {
      id: row.id,
      reference: row.reference,
      type: row.transaction_type,
      network: row.network_code,
      recipient: row.recipient,
      amountKobo: toInt(row.amount_kobo),
      status: row.status,
      statusReason: row.status_reason,
      token: row.token,
      units: row.units,
      serialNumber: row.serial_number,
      providerReference: row.provider_reference,
      metadata: row.metadata ?? {},
      refundedAt: row.refunded_at,
      refundReference: row.refund_reference,
      createdAt: row.created_at,
      completedAt: row.completed_at,
    },
  });
}
