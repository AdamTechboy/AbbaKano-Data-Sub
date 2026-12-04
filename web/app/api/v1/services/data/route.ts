import { purchaseRoute, validationError } from '@/server/services/purchase-route';
import { dataPurchaseSchema } from '@/server/validation/schemas';

export const dynamic = 'force-dynamic';

/** POST /api/v1/services/data — purchase a data bundle (price computed server-side). */
export const POST = purchaseRoute(
  'data',
  (body) => {
    const parsed = dataPurchaseSchema.safeParse(body);
    return parsed.success ? { ok: true, data: parsed.data } : validationError(parsed.error);
  },
  (data) => ({
    planCode: data.planCode,
    phone: data.phone,
    pin: data.pin,
  })
);
