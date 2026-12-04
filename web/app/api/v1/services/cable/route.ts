import { purchaseRoute, validationError } from '@/server/services/purchase-route';
import { cableSchema } from '@/server/validation/schemas';

export const dynamic = 'force-dynamic';

/** POST /api/v1/services/cable — cable TV subscription purchase. */
export const POST = purchaseRoute(
  'cable_tv',
  (body) => {
    const parsed = cableSchema.safeParse(body);
    return parsed.success ? { ok: true, data: parsed.data } : validationError(parsed.error);
  },
  (data) => ({
    provider: data.provider,
    packageCode: data.packageCode,
    smartcardNumber: data.smartcardNumber,
    phone: data.phone,
    pin: data.pin,
  })
);
