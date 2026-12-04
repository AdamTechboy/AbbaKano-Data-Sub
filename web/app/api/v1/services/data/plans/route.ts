import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { listDataPlans } from '@/server/services/catalog';
import { rateLimit, RateLimits } from '@/server/security/rate-limit';
import { DatabaseNotConfiguredError } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/services/data/plans?network=MTN
 * Public plan catalogue with SERVER-side prices. Prices are per-caller:
 * agent pricing is applied when the caller is authenticated.
 */
export async function GET(req: NextRequest) {
  const rl = rateLimit('data-plans', RateLimits.read.limit, RateLimits.read.windowMs);
  if (!rl.allowed) return fail('RATE_LIMITED', 'Too many requests. Please slow down.', 429);

  try {
    const network = req.nextUrl.searchParams.get('network');
    const plans = await listDataPlans(network ?? undefined);
    return ok({
      plans: plans.map((p) => ({
        planCode: p.plan_code,
        network: p.network_code,
        name: p.name,
        volumeMb: p.volume_mb,
        validityDays: p.validity_days,
        category: p.category,
        priceKobo: p.retail_price_kobo,
        priceNaira: p.retail_price_kobo / 100,
      })),
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return fail('SETUP_REQUIRED', 'Data plans are unavailable until the database is configured.', 503);
    }
    console.error('[data.plans]', err instanceof Error ? err.message : err);
    return fail('INTERNAL_ERROR', 'Could not load data plans right now.', 500);
  }
}
