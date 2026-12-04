import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { verifyPayment, findPaymentIntent } from '@/server/payments/paystack';
import { creditDepositOnce, markDepositFailed } from '@/server/payments/deposits';
import { toInt } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/wallet/fund/verify { reference }
 * Server-side, authoritative verification of a deposit (called when the user
 * returns from the payment page). The webhook remains the source of truth for
 * asynchronous confirmation; verify() is safe to call repeatedly because
 * crediting is idempotent.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as { reference?: string } | null;
  const reference = body?.reference?.trim();
  if (!reference) return fail('VALIDATION_ERROR', 'A payment reference is required.', 422);

  const intent = await findPaymentIntent(reference);
  if (!intent || intent.user_id !== auth.subject.id) {
    return fail('NOT_FOUND', 'No matching payment was found for this reference.', 404);
  }
  if (intent.status === 'success') {
    return ok({ status: 'success', credited: true, amountKobo: toInt(intent.amount_kobo), message: 'Your wallet was already credited.' });
  }

  try {
    const verified = await verifyPayment(reference);
    if (verified.status === 'success') {
      const credit = await creditDepositOnce(reference, { feesKobo: verified.feesKobo });
      return ok({
        status: 'success',
        credited: credit.credited,
        amountKobo: verified.amountKobo,
        message: credit.credited ? 'Wallet funded successfully.' : 'Your wallet was already credited.',
      });
    }
    if (verified.status === 'failed' || verified.status === 'abandoned') {
      await markDepositFailed(reference, `provider status: ${verified.status}`);
      return ok({ status: verified.status, credited: false, amountKobo: 0, message: 'The payment did not complete. No money was deducted for a failed charge.' });
    }
    return ok({ status: 'pending', credited: false, amountKobo: 0, message: 'The payment is still processing. Your wallet updates automatically once Paystack confirms it.' });
  } catch (err) {
    console.error('[fund.verify] failed:', err instanceof Error ? err.message : err);
    return ok({ status: 'pending', credited: false, amountKobo: 0, message: 'We could not reach the payment provider yet. Your wallet updates automatically once confirmed.' });
  }
}
