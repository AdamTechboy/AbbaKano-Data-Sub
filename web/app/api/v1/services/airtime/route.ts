import { purchaseRoute, validationError } from '@/server/services/purchase-route';
import { airtimeSchema } from '@/server/validation/schemas';

export const dynamic = 'force-dynamic';

/** POST /api/v1/services/airtime — purchase airtime (price computed server-side). */
export const POST = purchaseRoute(
  'airtime',
  (body) => {
    const parsed = airtimeSchema.safeParse(body);
    return parsed.success ? { ok: true, data: parsed.data } : validationError(parsed.error);
  },
  (data) => ({
    network: data.network,
    amountNaira: data.amount,
    phone: data.phone,
    pin: data.pin,
  })
);
