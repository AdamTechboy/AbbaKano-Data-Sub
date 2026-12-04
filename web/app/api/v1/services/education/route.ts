import { purchaseRoute, validationError } from '@/server/services/purchase-route';
import { educationSchema } from '@/server/validation/schemas';

export const dynamic = 'force-dynamic';

/** POST /api/v1/services/education — exam PIN purchase (WAEC/NECO/NABTEB/JAMB). */
export const POST = purchaseRoute(
  'education',
  (body) => {
    const parsed = educationSchema.safeParse(body);
    return parsed.success ? { ok: true, data: parsed.data } : validationError(parsed.error);
  },
  (data) => ({
    examBody: data.examBody,
    quantity: data.quantity,
    phone: data.phone,
    pin: data.pin,
  })
);
