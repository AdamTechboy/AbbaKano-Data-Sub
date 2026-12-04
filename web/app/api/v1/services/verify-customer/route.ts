import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { rateLimit, RateLimits } from '@/server/security/rate-limit';
import { isSandboxMode } from '@/server/providers/registry';

export const dynamic = 'force-dynamic';

const verifySchema = z.object({
  service: z.enum(['electricity', 'cable_tv']),
  provider: z.string().trim().min(1).max(60),
  meterNumber: z.string().trim().min(6).max(30).optional(),
  smartcardNumber: z.string().trim().min(5).max(30).optional(),
});

/**
 * POST /api/v1/services/verify-customer
 *
 * Optional customer verification (meter/smartcard) before purchase.
 *
 * HONESTY RULE: verification depends on the VTU provider supporting it. In
 * sandbox mode the response is clearly labelled as simulated. Without a real
 * provider integration this endpoint reports available=false — it NEVER
 * fabricates customer names or account details. Purchases remain possible
 * without verification; final pricing is always computed server-side.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;
  const rl = rateLimit(`verify:${auth.subject.id}`, RateLimits.read.limit, RateLimits.read.windowMs);
  if (!rl.allowed) return fail('RATE_LIMITED', 'Too many requests. Please slow down.', 429);

  const parsed = verifySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', 'Provide service, provider and a meter/smartcard number.', 422);
  }
  const { service, provider, meterNumber, smartcardNumber } = parsed.data;
  const reference = meterNumber || smartcardNumber || '';

  if (service === 'electricity' && !meterNumber) {
    return fail('VALIDATION_ERROR', 'meterNumber is required for electricity verification.', 422);
  }
  if (service === 'cable_tv' && !smartcardNumber) {
    return fail('VALIDATION_ERROR', 'smartcardNumber is required for cable TV verification.', 422);
  }

  if (isSandboxMode()) {
    // Clearly labelled sandbox simulation — no real customer data exists here.
    return ok({
      available: true,
      sandbox: true,
      customerName: `SANDBOX CUSTOMER (${reference})`,
      selectionToken: `SBX-${provider}-${reference}`,
      message: 'Sandbox mode: verification is simulated. Configure a real VTU provider for live verification.',
    });
  }

  // A real adapter would call the provider's customer-lookup endpoint here
  // (see docs/VTU_PROVIDER_SETUP.md). Until one is implemented, be honest.
  return ok({
    available: false,
    customerName: null,
    message:
      'Customer verification requires a configured VTU provider integration. You can still complete your purchase without verification — the server validates the details at purchase time.',
  });
}
