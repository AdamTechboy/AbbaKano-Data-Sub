import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { pinSchema } from '@/server/validation/schemas';
import { hasPin, setPinSecret, verifyPinOrThrow, PinLockedError, InvalidPinError } from '@/server/security/pin';
import { rateLimit, RateLimits } from '@/server/security/rate-limit';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/auth/pin — whether the caller has a transaction PIN configured.
 * POST /api/v1/auth/pin — set (first time) or change (requires currentPin).
 * PUT  /api/v1/auth/pin — verify a PIN (used by biometric-linked checkouts).
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;
  const configured = await hasPin(auth.subject.id);
  return ok({ hasPin: configured });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;
  const rl = rateLimit(`pin:${auth.subject.id}`, RateLimits.pin.limit, RateLimits.pin.windowMs);
  if (!rl.allowed) return fail('RATE_LIMITED', 'Too many PIN attempts. Try again shortly.', 429);

  const body = await req.json().catch(() => null) as { pin?: string; currentPin?: string } | null;
  const parsed = pinSchema.safeParse(body?.pin);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', 'PIN must be 4 to 6 digits.', 422);
  }

  const alreadyHas = await hasPin(auth.subject.id);
  if (alreadyHas) {
    if (!body?.currentPin) {
      return fail('VALIDATION_ERROR', 'Enter your current PIN to change it.', 422);
    }
    try {
      await verifyPinOrThrow(auth.subject.id, body.currentPin);
    } catch (err) {
      if (err instanceof PinLockedError) {
        return fail('PIN_LOCKED', `Too many incorrect attempts. Try again in ${err.retryAfterMinutes} minute(s).`, 423);
      }
      return fail('INVALID_PIN', 'Your current PIN is incorrect.', 422);
    }
  }

  await setPinSecret(auth.subject.id, parsed.data);
  await writeAudit({
    actorUserId: auth.subject.id,
    action: alreadyHas ? 'pin.change' : 'pin.set',
    entityType: 'pin_secret',
    entityId: auth.subject.id,
    req,
  });
  return ok({ message: alreadyHas ? 'Transaction PIN updated.' : 'Transaction PIN configured.' });
}

export async function PUT(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;
  const rl = rateLimit(`pin-verify:${auth.subject.id}`, RateLimits.pin.limit, RateLimits.pin.windowMs);
  if (!rl.allowed) return fail('RATE_LIMITED', 'Too many PIN attempts. Try again shortly.', 429);

  const body = await req.json().catch(() => null) as { pin?: string } | null;
  const parsed = pinSchema.safeParse(body?.pin);
  if (!parsed.success) return fail('VALIDATION_ERROR', 'Enter your PIN.', 422);

  try {
    await verifyPinOrThrow(auth.subject.id, parsed.data);
    return ok({ verified: true });
  } catch (err) {
    if (err instanceof PinLockedError) {
      return fail('PIN_LOCKED', `Too many incorrect attempts. Try again in ${err.retryAfterMinutes} minute(s).`, 423);
    }
    if (err instanceof InvalidPinError) {
      return fail('INVALID_PIN', 'Incorrect transaction PIN.', 422);
    }
    return fail('INTERNAL_ERROR', 'PIN verification failed.', 500);
  }
}
