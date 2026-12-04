import { z } from 'zod';

/** Nigerian phone numbers: 0801…, +2348…, 2348… forms normalised to +234XXXXXXXXXX. */
export function normalizeNigerianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  let local = '';
  if (digits.startsWith('234')) local = digits.slice(3);
  else if (digits.startsWith('0')) local = digits.slice(1);
  else local = digits;
  if (!/^[789]\d{9}$/.test(local)) return null;
  return `+234${local}`;
}

export const phoneSchema = z
  .string()
  .min(7)
  .transform((val, ctx) => {
    const normalized = normalizeNigerianPhone(val);
    if (!normalized) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid Nigerian phone number (e.g. 08012345678).' });
      return z.NEVER;
    }
    return normalized;
  });

export const pinSchema = z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits.');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  phone: phoneSchema,
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').optional().or(z.literal('')),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(72),
  pin: pinSchema,
  referralCode: z.string().trim().max(20).optional(),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(72),
});

export const airtimeSchema = z.object({
  network: z.enum(['MTN', 'AIRTEL', 'GLO', '9MOBILE']),
  phone: phoneSchema,
  amount: z.number().int().positive().max(1_000_000), // naira
  pin: pinSchema,
});

export const dataPurchaseSchema = z.object({
  planCode: z.string().trim().min(1).max(80),
  phone: phoneSchema,
  pin: pinSchema,
});

export const electricitySchema = z.object({
  disco: z.string().trim().min(1).max(60),
  meterNumber: z.string().trim().min(6).max(30),
  meterType: z.enum(['prepaid', 'postpaid']),
  amount: z.number().int().positive().max(1_000_000),
  phone: phoneSchema,
  pin: pinSchema,
});

export const cableSchema = z.object({
  provider: z.string().trim().min(1).max(40),
  packageCode: z.string().trim().min(1).max(80),
  smartcardNumber: z.string().trim().min(5).max(30),
  phone: phoneSchema,
  pin: pinSchema,
});

export const educationSchema = z.object({
  examBody: z.enum(['WAEC', 'NECO', 'NABTEB', 'JAMB']),
  quantity: z.number().int().min(1).max(10).default(1),
  phone: phoneSchema,
  pin: pinSchema,
});

export const fundWalletSchema = z.object({
  amount: z.number().int().min(10000).max(5_000_000), // kobo: min ₦100, max ₦50,000
  callbackUrl: z.string().url().optional(),
});

export const withdrawalSchema = z.object({
  amount: z.number().int().positive().max(5_000_000),
  bankName: z.string().trim().min(2).max(80),
  accountNumber: z.string().regex(/^\d{10}$/, 'Enter a valid 10-digit bank account number.'),
  accountName: z.string().trim().min(2).max(120),
  note: z.string().trim().max(500).optional(),
});

export const agentApplySchema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required.').max(120),
  businessAddress: z.string().trim().max(200).optional(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: phoneSchema.optional(),
  email: z.string().trim().toLowerCase().email().optional(),
});
