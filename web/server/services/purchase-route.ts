import { NextRequest, NextResponse } from 'next/server';
import { fail, ok } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { rateLimit, RateLimits } from '@/server/security/rate-limit';
import { executePurchase, PurchaseError, PurchaseErrorWithRefund, ServiceType, PurchaseRequest } from '@/server/services/purchase';
import { claimOrGet, storeResponse, requestHash } from '@/server/security/idempotency';
import { DatabaseNotConfiguredError } from '@/server/database/db';

/**
 * Shared handler for all VTU purchase routes. Adds:
 *  - authentication + rate limiting
 *  - request validation BEFORE any financial step
 *  - idempotency via the Idempotency-Key header (the mobile app sends one)
 *  - consistent error mapping (no stack traces to clients)
 */
export function purchaseRoute<T>(
  serviceType: ServiceType,
  parse: (body: unknown) => { ok: true; data: T } | { ok: false; error: NextResponse },
  buildRequest: (data: T) => Omit<PurchaseRequest, 'userId' | 'serviceType' | 'idempotencyKey' | 'req'>
) {
  return async function handler(req: NextRequest): Promise<NextResponse> {
    const auth = await requireUser(req);
    if (isResponse(auth)) return auth.response;

    const rl = rateLimit(`purchase:${auth.subject.id}`, RateLimits.purchase.limit, RateLimits.purchase.windowMs);
    if (!rl.allowed) {
      return fail('RATE_LIMITED', 'Too many purchases in a short time. Please wait a minute.', 429, { retryAfterSeconds: rl.retryAfterSeconds });
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = parse(rawBody);
    if (!parsed.ok) return parsed.error;

    const idempotencyHeader = req.headers.get('idempotency-key')?.trim();
    const idempotencyKey =
      ((typeof rawBody === 'object' && rawBody !== null && typeof (rawBody as Record<string, unknown>).idempotencyKey === 'string')
        ? String((rawBody as Record<string, unknown>).idempotencyKey).trim()
        : '') || idempotencyHeader || `web-${auth.subject.id}-${serviceType}`;

    try {
      // Idempotency: identical retries return the stored outcome.
      const claim = await claimOrGet<{ status: number; body: unknown }>(
        `${serviceType}:${idempotencyKey}`,
        auth.subject.id,
        `/api/v1/services/${serviceType}`,
        requestHash(rawBody)
      );
      if (!claim.claimed) {
        if (claim.stored) {
          return NextResponse.json(claim.stored.body, { status: claim.stored.status });
        }
        return fail('CONFLICT', 'This request is still being processed. Please wait a moment.', 409);
      }

      const receipt = await executePurchase({
        ...buildRequest(parsed.data),
        userId: auth.subject.id,
        serviceType,
        idempotencyKey,
        req,
      });

      const payload = { success: true as const, data: receipt };
      await storeResponse(`${serviceType}:${idempotencyKey}`, 200, payload);
      return NextResponse.json(payload, { status: 200 });
    } catch (err) {
      if (err instanceof PurchaseErrorWithRefund) {
        const payload = {
          success: false as const,
          error: { code: err.code, message: err.message, details: { reference: err.reference, balanceKobo: err.balanceKobo, refunded: true } },
        };
        await storeResponse(`${serviceType}:${idempotencyKey}`, 402, payload).catch(() => {});
        return NextResponse.json(payload, { status: 402 });
      }
      if (err instanceof PurchaseError) {
        const status = err.code === 'INSUFFICIENT_FUNDS' ? 402
          : err.code === 'VALIDATION_ERROR' ? 422
          : err.code === 'NOT_FOUND' ? 404
          : err.code === 'CONFLICT' ? 409
          : 400;
        const payload = { success: false as const, error: { code: err.code, message: err.message } };
        await storeResponse(`${serviceType}:${idempotencyKey}`, status, payload).catch(() => {});
        return NextResponse.json(payload, { status });
      }
      if (err instanceof DatabaseNotConfiguredError) {
        return fail('SETUP_REQUIRED', 'The backend database is not configured yet. See docs/SUPABASE_SETUP.md.', 503);
      }
      if (err instanceof Error && (err.name === 'InvalidPinError')) {
        return fail('INVALID_PIN', 'Incorrect transaction PIN.', 422);
      }
      if (err instanceof Error && (err.name === 'PinLockedError')) {
        return fail('PIN_LOCKED', 'Your transaction PIN is temporarily locked after too many attempts. Try again later.', 423);
      }
      console.error(`[${serviceType}.purchase] unexpected error:`, err instanceof Error ? err.message : err);
      return fail('INTERNAL_ERROR', 'We could not complete your request. Please try again.', 500);
    }
  };
}

/** Builds a 422 validation failure response from a zod error. */
export function validationError(zodError: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } }): { ok: false; error: NextResponse } {
  return { ok: false, error: fail('VALIDATION_ERROR', 'Please check the highlighted fields.', 422, zodError.flatten().fieldErrors) };
}
