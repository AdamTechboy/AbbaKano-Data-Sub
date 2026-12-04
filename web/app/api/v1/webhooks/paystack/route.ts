import { NextRequest, NextResponse } from 'next/server';
import { verifyWebhookSignature, recordWebhookEvent, markWebhookProcessed } from '@/server/payments/paystack';
import { creditDepositOnce, markDepositFailed } from '@/server/payments/deposits';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/webhooks/paystack
 *
 * Security:
 *  1. HMAC-SHA512 signature verification against the RAW body.
 *  2. Duplicate-event protection (unique event id per provider).
 *  3. Idempotent wallet credit (unique DEP-<reference> movement).
 *  4. Never trusts amounts from the webhook — the credited amount is the one
 *     recorded in payment_intents when the deposit was initialized.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-paystack-signature');

  const valid = verifyWebhookSignature(rawBody, signature);
  if (!valid) {
    return NextResponse.json({ success: false, error: { code: 'FORBIDDEN', message: 'Invalid signature' } }, { status: 401 });
  }

  let event: { event?: string; data?: { reference?: string; status?: string; fees?: number; paid_at?: string; metadata?: Record<string, unknown> } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid payload' } }, { status: 400 });
  }

  const eventName = event.event || 'unknown';
  const data = event.data || {};
  const reference = data.reference || '';
  const eventId = `${eventName}:${reference}:${data.paid_at ?? ''}`;

  const isNew = await recordWebhookEvent('paystack', eventId, event);
  if (!isNew) {
    // Duplicate delivery — already processed or processing.
    return NextResponse.json({ success: true, data: { duplicate: true } });
  }

  try {
    if (eventName === 'charge.success' && data.status === 'success' && reference) {
      await creditDepositOnce(reference, { feesKobo: data.fees ?? 0 });
    } else if (eventName === 'charge.failed' && reference) {
      await markDepositFailed(reference, 'provider webhook: charge.failed');
    }
    await markWebhookProcessed(await getEventRowId(eventId));
    return NextResponse.json({ success: true, data: { processed: true } });
  } catch (err) {
    console.error('[paystack.webhook] processing failed:', err instanceof Error ? err.message : err);
    // Return 500 so Paystack retries; duplicate protection keeps it safe.
    return NextResponse.json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Webhook processing failed' } }, { status: 500 });
  }
}

async function getEventRowId(eventId: string): Promise<number> {
  const { queryOne } = await import('@/server/database/db');
  const row = await queryOne<{ id: number }>(
    `SELECT id FROM payment_webhook_events WHERE provider = 'paystack' AND event_id = $1`,
    [eventId]
  );
  return row?.id ?? 0;
}
