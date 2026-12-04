import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, toInt } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/** GET /api/v1/admin/payments — deposit intents + webhook event log. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'payments');
  if (isResponse(auth)) return auth.response;

  const status = req.nextUrl.searchParams.get('status');
  const conditions = status && ['initialized', 'pending', 'success', 'failed', 'abandoned'].includes(status)
    ? 'WHERE pi.status = $1'
    : '';
  const values = status && ['initialized', 'pending', 'success', 'failed', 'abandoned'].includes(status) ? [status] : [];

  const intents = await query(
    `SELECT pi.*, p.full_name AS customer_name, p.phone AS customer_phone
       FROM payment_intents pi
       JOIN profiles p ON p.id = pi.user_id
      ${conditions}
      ORDER BY pi.created_at DESC LIMIT 200`,
    values
  );
  const events = await query(
    `SELECT id, provider, event_id, processed_at, created_at
       FROM payment_webhook_events
      ORDER BY created_at DESC LIMIT 100`
  );

  return ok({
    deposits: intents.rows.map((d) => ({
      id: d.id,
      reference: d.reference,
      customerName: d.customer_name,
      customerPhone: d.customer_phone,
      amountKobo: toInt(d.amount_kobo),
      feesKobo: toInt(d.fees_kobo),
      status: d.status,
      creditedAt: d.credited_at,
      createdAt: d.created_at,
    })),
    webhookEvents: events.rows,
  });
}
