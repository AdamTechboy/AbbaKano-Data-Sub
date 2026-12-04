import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { listDataPlans, listProducts } from '@/server/services/catalog';
import { rateLimit, RateLimits } from '@/server/security/rate-limit';
import { DatabaseNotConfiguredError } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/services/billers?service=airtime|data|electricity|cable_tv|education
 *
 * Authoritative biller catalogue — the UI never hardcodes prices. Cable TV
 * products are grouped into providers with packages; other services return
 * a flat list of purchasable items.
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;
  const rl = rateLimit(`billers:${auth.subject.id}`, RateLimits.read.limit, RateLimits.read.windowMs);
  if (!rl.allowed) return fail('RATE_LIMITED', 'Too many requests. Please slow down.', 429);

  const service = req.nextUrl.searchParams.get('service') || '';
  if (!['airtime', 'data', 'electricity', 'cable_tv', 'education'].includes(service)) {
    return fail('VALIDATION_ERROR', 'The service parameter must be airtime, data, electricity, cable_tv or education.', 422);
  }

  try {
    if (service === 'data') {
      const plans = await listDataPlans();
      return ok({
        service,
        billers: plans.map((p) => ({
          code: p.plan_code,
          name: p.name,
          network: p.network_code,
          volumeMb: p.volume_mb,
          validityDays: p.validity_days,
          amountType: 'fixed',
          fixedPriceKobo: p.retail_price_kobo,
        })),
      });
    }

    const products = await listProducts(service);

    if (service === 'cable_tv') {
      // Group package products by provider.
      const byProvider = new Map<string, { code: string; name: string; packages: { code: string; name: string; priceKobo: number }[] }>();
      for (const p of products) {
        const providerCode = (p.provider_code || p.name).toUpperCase();
        if (!byProvider.has(providerCode)) {
          byProvider.set(providerCode, { code: providerCode, name: providerCode, packages: [] });
        }
        byProvider.get(providerCode)!.packages.push({
          code: p.sku,
          name: p.name,
          priceKobo: p.retail_price_kobo,
        });
      }
      return ok({ service, billers: Array.from(byProvider.values()) });
    }

    return ok({
      service,
      billers: products.map((p) => ({
        code: p.provider_code || p.network_code || p.sku,
        sku: p.sku,
        name: p.name,
        amountType: p.amount_type,
        fixedPriceKobo: p.fixed_price_kobo,
        minAmountKobo: p.min_amount_kobo,
        maxAmountKobo: p.max_amount_kobo,
        priceKobo: p.retail_price_kobo,
      })),
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return fail('SETUP_REQUIRED', 'The biller catalogue is unavailable until the database is configured.', 503);
    }
    console.error('[billers]', err instanceof Error ? err.message : err);
    return fail('INTERNAL_ERROR', 'Could not load billers right now.', 500);
  }
}
