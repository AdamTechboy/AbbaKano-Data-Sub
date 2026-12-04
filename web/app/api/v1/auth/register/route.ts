import { NextRequest } from 'next/server';
import { brandAliasEmail } from '@/lib/brand';
import { registerSchema } from '@/server/validation/schemas';
import { ok, fail } from '@/server/api/response';
import { rateLimit, RateLimits } from '@/server/security/rate-limit';
import { getClientIp } from '@/server/api/request';
import { query, queryOne, withTransaction } from '@/server/database/db';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { setPinSecret } from '@/server/security/pin';
import { processRegistrationReward } from '@/server/referrals/engine';
import { generateUniqueReferralCode } from '@/server/agents/codes';
import { writeAudit } from '@/server/security/audit';
import { configStatus } from '@/server/config/env';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/auth/register
 *
 * Server-side registration (replaces the old unversioned Edge Function):
 *  1. validates input (Nigerian phone, password length, PIN format)
 *  2. creates the Supabase auth user via the service-role client
 *  3. creates profile + wallet (the DB trigger may also do this; we upsert
 *     defensively so registration works on any project state)
 *  4. links the referral (self-referral structurally impossible for a brand
 *     new user, still guarded) and settles a configured registration reward
 *  5. hashes and stores the transaction PIN (server-side only)
 *
 * Phone-only customers get a deterministic alias email on BRAND.aliasEmailDomain
 * (Supabase Auth requires an email) — the same scheme the mobile and web
 * login flows already use as a fallback.
 */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`register:${ip}`, RateLimits.auth.limit, RateLimits.auth.windowMs);
  if (!rl.allowed) {
    return fail('RATE_LIMITED', 'Too many attempts. Please wait a moment and try again.', 429, {
      retryAfterSeconds: rl.retryAfterSeconds,
    });
  }

  if (!configStatus.database || !configStatus.supabaseAdmin) {
    return fail(
      'SETUP_REQUIRED',
      'Registration is not available yet: the backend database is not configured. See docs/SUPABASE_SETUP.md.',
      503
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail('VALIDATION_ERROR', 'Request body must be JSON.', 400);
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', 'Please check the highlighted fields.', 422, parsed.error.flatten().fieldErrors);
  }
  const { fullName, phone, email, password, pin, referralCode } = parsed.data;

  const admin = getSupabaseAdmin();
  const cleanPhoneDigits = phone.replace(/\D/g, '').slice(-10);
  const effectiveEmail = email || brandAliasEmail(cleanPhoneDigits);

  // Pre-checks for friendlier errors (auth errors come back generic otherwise).
  const phoneTaken = await queryOne(`SELECT id FROM profiles WHERE phone = $1 LIMIT 1`, [phone]);
  if (phoneTaken) {
    return fail('CONFLICT', 'This phone number is already registered. Try signing in instead.', 409);
  }
  const emailTaken = await queryOne(`SELECT id FROM profiles WHERE email = $1 LIMIT 1`, [effectiveEmail]);
  if (emailTaken) {
    return fail('CONFLICT', 'This email address is already registered. Try signing in instead.', 409);
  }

  // Resolve referral BEFORE creating the user (reject invalid codes early).
  let referrerId: string | null = null;
  if (referralCode) {
    const referrer = await queryOne<{ id: string }>(
      `SELECT id FROM profiles WHERE referral_code = $1 LIMIT 1`,
      [referralCode.toUpperCase()]
    );
    if (!referrer) {
      return fail('VALIDATION_ERROR', 'That referral code is not valid.', 422, {
        referralCode: ['That referral code is not valid.'],
      });
    }
    referrerId = referrer.id;
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: effectiveEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, phone },
  });
  if (createError || !created.user) {
    const msg = createError?.message || '';
    if (msg.toLowerCase().includes('already')) {
      return fail('CONFLICT', 'An account with these details already exists. Try signing in.', 409);
    }
    console.error('[register] createUser failed:', msg);
    return fail('INTERNAL_ERROR', 'Could not create your account right now. Please try again.', 500);
  }
  const userId = created.user.id;

  try {
    const referralCodeOut = await withTransaction(async (client) => {
      // The DB trigger may not exist yet on a fresh project — upsert defensively.
      const profileExists = await client.query(`SELECT id FROM profiles WHERE id = $1`, [userId]);
      if (!profileExists.rows[0]) {
        const code = await generateUniqueReferralCode();
        await client.query(
          `INSERT INTO profiles (id, email, phone, full_name, status, referral_code, referred_by, email_verified, phone_verified)
           VALUES ($1, $2, $3, $4, 'active', $5, $6, true, true)`,
          [userId, effectiveEmail, phone, fullName, code, referrerId]
        );
      } else {
        await client.query(
          `UPDATE profiles
              SET email = $2, phone = $3, full_name = $4, referred_by = $5,
                  email_verified = true, phone_verified = true, updated_at = now()
            WHERE id = $1`,
          [userId, effectiveEmail, phone, fullName, referrerId]
        );
      }

      // Wallet row must exist for every user.
      await client.query(
        `INSERT INTO wallets (user_id, balance_kobo, currency) VALUES ($1, 0, 'NGN')
         ON CONFLICT (user_id) DO NOTHING`,
        [userId]
      );

      if (referrerId) {
        await client.query(
          `INSERT INTO referrals (referrer_user_id, referred_user_id, code_used, status)
           VALUES ($1, $2, $3, 'active')
           ON CONFLICT (referred_user_id) DO NOTHING`,
          [referrerId, userId, referralCode!.toUpperCase()]
        );
      }

      // PIN hash stored server-side only.
      await setPinSecret(userId, pin);

      if (referrerId) {
        await processRegistrationReward(client, userId);
      }
      return (
        await client.query<{ referral_code: string }>(
          `SELECT referral_code FROM profiles WHERE id = $1`,
          [userId]
        )
      ).rows[0]?.referral_code ?? null;
    });

    await writeAudit({
      actorUserId: userId,
      action: 'auth.register',
      entityType: 'profile',
      entityId: userId,
      metadata: { phone: phone.slice(0, 6) + '***', referralUsed: Boolean(referrerId) },
      req,
    });

    return ok(
      {
        userId,
        referralCode: referralCodeOut,
        message: 'Account created successfully. You can now sign in.',
      },
      201
    );
  } catch (err) {
    console.error('[register] profile creation failed:', err instanceof Error ? err.message : err);
    // Roll the auth user back so we never leave auth users without profiles.
    try {
      await admin.auth.admin.deleteUser(userId);
    } catch {
      // ignore cleanup failure
    }
    return fail('INTERNAL_ERROR', 'Your account could not be completed. Please try again.', 500);
  }
}
