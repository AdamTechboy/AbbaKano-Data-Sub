import { NextRequest } from 'next/server';
import { BRAND } from '@/lib/brand';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { fundWalletSchema } from '@/server/validation/schemas';
import { configStatus, env } from '@/server/config/env';
import { initializePayment } from '@/server/payments/paystack';
import { query } from '@/server/database/db';
import { rateLimit, RateLimits } from '@/server/security/rate-limit';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/wallet/fund — initialize a Paystack deposit.
 *
 * The amount and reference are fixed on the SERVER. If Paystack keys are not
 * configured, returns SETUP_REQUIRED (never a fake account number).
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const rl = rateLimit(`fund:${auth.subject.id}`, RateLimits.wallet.limit, RateLimits.wallet.windowMs);
  if (!rl.allowed) return fail('RATE_LIMITED', 'Too many funding attempts. Please wait a moment.', 429);

  if (!configStatus.paystack) {
    return fail(
      'SETUP_REQUIRED',
      'Wallet funding is not available yet: Paystack credentials have not been configured. See docs/PAYSTACK_SETUP.md.',
      503
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = fundWalletSchema.safeParse(body);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', 'Enter a funding amount between ₦100 and ₦50,000.', 422, parsed.error.flatten().fieldErrors);
  }
  const { amount, callbackUrl } = parsed.data;

  try {
    const callback = callbackUrl || `${env.appUrl}/wallet?payment=callback`;
    const payment = await initializePayment({
      userId: auth.subject.id,
      email: auth.subject.email || `customer@${BRAND.aliasEmailDomain}`,
      amountKobo: amount,
      callbackUrl: callback,
      metadata: { userId: auth.subject.id, kind: 'wallet_funding' },
    });

    await query(
      `INSERT INTO payment_intents (user_id, reference, provider, amount_kobo, currency, status, metadata)
       VALUES ($1, $2, 'paystack', $3, 'NGN', 'initialized', $4)`,
      [auth.subject.id, payment.reference, amount, JSON.stringify({ kind: 'wallet_funding' })]
    );

    await writeAudit({
      actorUserId: auth.subject.id,
      action: 'wallet.fund_init',
      entityType: 'payment_intent',
      entityId: payment.reference,
      metadata: { amountKobo: amount },
      req,
    });

    return ok({
      reference: payment.reference,
      authorizationUrl: payment.authorizationUrl,
      accessCode: payment.accessCode,
      amountKobo: amount,
    }, 201);
  } catch (err) {
    console.error('[fund] paystack initialize failed:', err instanceof Error ? err.message : err);
    return fail('PAYMENT_ERROR', 'Could not start the payment. Please try again shortly.', 502);
  }
}
