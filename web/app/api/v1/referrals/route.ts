import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { query, queryOne, toInt } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/referrals — caller's referral dashboard.
 * Separate from agent commissions: shows referred users and referral rewards.
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;
  const userId = auth.subject.id;

  const configRow = await queryOne<{ is_enabled: boolean; registration_reward_kobo: number; first_transaction_reward_kobo: number }>(
    `SELECT is_enabled, registration_reward_kobo, first_transaction_reward_kobo FROM referral_config LIMIT 1`
  );

  const referred = await query(
    `SELECT r.id, r.status, r.created_at,
            CASE WHEN p.full_name <> 'Closed account' THEN SPLIT_PART(p.full_name, ' ', 1) ELSE 'A user' END AS first_name,
            p.created_at AS joined_at
       FROM referrals r
       JOIN profiles p ON p.id = r.referred_user_id
      WHERE r.referrer_user_id = $1
      ORDER BY r.created_at DESC
      LIMIT 100`,
    [userId]
  );

  const rewards = await query(
    `SELECT id, trigger_event, amount_kobo, status, vtu_transaction_reference, settled_at, created_at
       FROM referral_rewards
      WHERE referrer_user_id = $1
      ORDER BY created_at DESC
      LIMIT 100`,
    [userId]
  );

  const totals = await queryOne<{ total: string; count: string }>(
    `SELECT COALESCE(SUM(amount_kobo), 0) AS total, COUNT(*) AS count
       FROM referral_rewards
      WHERE referrer_user_id = $1 AND status = 'settled'`,
    [userId]
  );

  return ok({
    referralCode: auth.subject.referralCode,
    isEnabled: configRow?.is_enabled ?? true,
    rewardRules: {
      registrationRewardKobo: configRow?.registration_reward_kobo ?? 0,
      firstTransactionRewardKobo: configRow?.first_transaction_reward_kobo ?? 0,
    },
    totals: {
      earnedKobo: Number(totals?.total ?? 0),
      settledRewards: Number(totals?.count ?? 0),
    },
    referredUsers: referred.rows.map((r) => ({
      id: r.id,
      firstName: r.first_name,
      status: r.status,
      joinedAt: r.joined_at,
      referralCreatedAt: r.created_at,
    })),
    rewards: rewards.rows.map((r) => ({
      id: r.id,
      trigger: r.trigger_event,
      amountKobo: toInt(r.amount_kobo),
      status: r.status,
      transactionReference: r.vtu_transaction_reference,
      settledAt: r.settled_at,
      createdAt: r.created_at,
    })),
  });
}
