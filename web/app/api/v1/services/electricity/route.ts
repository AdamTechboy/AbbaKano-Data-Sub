import { purchaseRoute, validationError } from '@/server/services/purchase-route';
import { electricitySchema } from '@/server/validation/schemas';

export const dynamic = 'force-dynamic';

/** POST /api/v1/services/electricity — purchase prepaid/postpaid electricity. */
export const POST = purchaseRoute(
  'electricity',
  (body) => {
    const parsed = electricitySchema.safeParse(body);
    return parsed.success ? { ok: true, data: parsed.data } : validationError(parsed.error);
  },
  (data) => ({
    disco: data.disco,
    meterNumber: data.meterNumber,
    meterType: data.meterType,
    amountNaira: data.amount,
    phone: data.phone,
    pin: data.pin,
  })
);
