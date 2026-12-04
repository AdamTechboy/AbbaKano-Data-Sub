import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, queryOne } from '@/server/database/db';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/admin/referrals — config + reward records.
 * PATCH /api/v1/admin/referrals — update reward configuration.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'referrals');
  if (isResponse(auth)) return auth.response;

  const config = await queryOne(`SELECT * FROM referral_config LIMIT 1`);
  const rewards = await query(
    `SELECT rr.*, r.code_used, pr.full_name AS referrer_name, pd.full_name AS referred_name,
            pd.phone AS referred_phone
       FROM referral_rewards rr
       JOIN referrals r ON r.id = rr.referral_id
       JOIN profiles pr ON pr.id = rr.referrer_user_id
       JOIN profiles pd ON pd.id = r.referred_user_id
      ORDER BY rr.created_at DESC LIMIT 200`
  );
  const referralList = await query(
    `SELECT r.*, pr.full_name AS referrer_name, pd.full_name AS referred_name, pd.phone AS referred_phone, pd.created_at AS referred_joined_at
       FROM referrals r
       JOIN profiles pr ON pr.id = r.referrer_user_id
       JOIN profiles pd ON pd.id = r.referred_user_id
      ORDER BY r.created_at DESC LIMIT 200`
  );

  return ok({ config, rewards: rewards.rows, referrals: referralList.rows });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req, 'referrals');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return fail('VALIDATION_ERROR', 'Request body must be JSON.', 422);

  await query(
    `UPDATE referral_config SET
        is_enabled = COALESCE($2, is_enabled),
        registration_reward_kobo = COALESCE($3, registration_reward_kobo),
        first_transaction_reward_kobo = COALESCE($4, first_transaction_reward_kobo),
        min_first_transaction_amount_kobo = COALESCE($5, min_first_transaction_amount_kobo),
        require_phone_verified_for_registration = COALESCE($6, require_phone_verified_for_registration),
        updated_at = now()
      WHERE id = (SELECT id FROM referral_config LIMIT 1)`,
    [
      typeof body.isEnabled === 'boolean' ? body.isEnabled : null,
      body.registrationRewardKobo != null ? Number(body.registrationRewardKobo) : null,
      body.firstTransactionRewardKobo != null ? Number(body.firstTransactionRewardKobo) : null,
      body.minFirstTransactionAmountKobo != null ? Number(body.minFirstTransactionAmountKobo) : null,
      typeof body.requirePhoneVerified === 'boolean' ? body.requirePhoneVerified : null,
    ]
  );

  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.settings_change',
    entityType: 'referral_config',
    entityId: 'referral_config',
    metadata: { module: 'referrals' },
    req,
  });
  return ok({ message: 'Referral configuration updated.' });
}
