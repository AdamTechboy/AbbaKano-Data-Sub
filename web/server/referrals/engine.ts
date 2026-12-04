import { PoolClient } from 'pg';
import { creditWallet } from '@/server/wallet/wallet-service';
import { PlatformAccounts } from '@/server/wallet/ledger';
import { writeAudit } from '@/server/security/audit';

/**
 * Referral engine — intentionally SEPARATE from agent commissions.
 *
 * Rewards are configured by the administrator in referral_config (singleton):
 *  - registration_reward_kobo: paid when the referred user completes signup
 *    (optionally gated on phone verification),
 *  - first_transaction_reward_kobo: paid on the referred user's FIRST
 *    qualifying successful transaction (>= min_first_transaction_amount_kobo).
 *
 * Duplicate protection: UNIQUE (referral_id, trigger_event) and the reward
 * row records the exact triggering transaction reference.
 */

export interface ReferralConfig {
  is_enabled: boolean;
  registration_reward_kobo: number;
  first_transaction_reward_kobo: number;
  min_first_transaction_amount_kobo: number;
  require_phone_verified_for_registration: boolean;
}

export async function getReferralConfig(client?: PoolClient): Promise<ReferralConfig | null> {
  const exec = client ?? ({ query: (sql: string, params: unknown[]) => import('@/server/database/db').then((m) => m.query(sql, params)) } as PoolClient);
  const res = await exec.query<ReferralConfig>(`SELECT * FROM referral_config LIMIT 1`);
  return res.rows[0] ?? null;
}

/** Called after a user completes registration with a valid referral code. */
export async function processRegistrationReward(
  client: PoolClient,
  referredUserId: string
): Promise<boolean> {
  const config = await getReferralConfig(client);
  if (!config || !config.is_enabled || config.registration_reward_kobo <= 0) return false;

  const referralRes = await client.query<{ id: string; referrer_user_id: string; status: string }>(
    `SELECT id, referrer_user_id, status FROM referrals WHERE referred_user_id = $1 LIMIT 1`,
    [referredUserId]
  );
  const referral = referralRes.rows[0];
  if (!referral) return false;

  if (config.require_phone_verified_for_registration) {
    const profileRes = await client.query<{ phone_verified: boolean }>(
      `SELECT phone_verified FROM profiles WHERE id = $1`,
      [referredUserId]
    );
    if (!profileRes.rows[0]?.phone_verified) return false;
  }

  const rewardRes = await client.query<{ id: string }>(
    `INSERT INTO referral_rewards (referral_id, referrer_user_id, trigger_event, amount_kobo, status, source)
     VALUES ($1, $2, 'registration', $3, 'settled', 'registration')
     ON CONFLICT (referral_id, trigger_event) DO NOTHING
     RETURNING id`,
    [referral.id, referral.referrer_user_id, config.registration_reward_kobo]
  );
  if (!rewardRes.rows[0]) return false;

  await creditWallet({
    userId: referral.referrer_user_id,
    amountKobo: config.registration_reward_kobo,
    reference: `REFR-${referral.id.slice(0, 8)}-REG`,
    movementType: 'referral_reward',
    counterAccount: PlatformAccounts.REFERRAL_REWARDS,
    description: 'Referral registration reward',
    metadata: { referralId: referral.id, trigger: 'registration' },
    client,
  });
  await client.query(
    `UPDATE referral_rewards SET settled_at = now(), wallet_credit_reference = $2 WHERE id = $1`,
    [rewardRes.rows[0].id, `REFR-${referral.id.slice(0, 8)}-REG`]
  );
  await client.query(
    `UPDATE referrals SET status = 'rewarded', updated_at = now() WHERE id = $1 AND status = 'active'`,
    [referral.id]
  );

  await writeAudit({
    action: 'referral.reward',
    entityType: 'referral',
    entityId: referral.id,
    metadata: { trigger: 'registration', amountKobo: config.registration_reward_kobo },
    client,
  });
  return true;
}

/** Called when a VTU transaction succeeds — pays the one-time first-transaction reward. */
export async function processFirstTransactionReward(
  client: PoolClient,
  tx: { id: string; reference: string; user_id: string; amount_kobo: string | number }
): Promise<boolean> {
  const config = await getReferralConfig(client);
  if (!config || !config.is_enabled || config.first_transaction_reward_kobo <= 0) return false;
  if (Number(tx.amount_kobo) < config.min_first_transaction_amount_kobo) return false;

  const referralRes = await client.query<{ id: string; referrer_user_id: string }>(
    `SELECT id, referrer_user_id FROM referrals
      WHERE referred_user_id = $1 AND status IN ('active', 'rewarded')
      LIMIT 1`,
    [tx.user_id]
  );
  const referral = referralRes.rows[0];
  if (!referral) return false;

  // First qualifying transaction only: no earlier successful transaction for this user.
  const earlierRes = await client.query<{ id: string }>(
    `SELECT id FROM vtu_transactions
      WHERE user_id = $1 AND status = 'successful' AND id <> $2
      LIMIT 1`,
    [tx.user_id, tx.id]
  );
  if (earlierRes.rows[0]) return false;

  const rewardRes = await client.query<{ id: string }>(
    `INSERT INTO referral_rewards
       (referral_id, referrer_user_id, trigger_event, amount_kobo, status, source, vtu_transaction_id, vtu_transaction_reference)
     VALUES ($1, $2, 'first_transaction', $3, 'settled', 'transaction', $4, $5)
     ON CONFLICT (referral_id, trigger_event) DO NOTHING
     RETURNING id`,
    [referral.id, referral.referrer_user_id, config.first_transaction_reward_kobo, tx.id, tx.reference]
  );
  if (!rewardRes.rows[0]) return false;

  const creditRef = `REFR-${referral.id.slice(0, 8)}-FIRST`;
  await creditWallet({
    userId: referral.referrer_user_id,
    amountKobo: config.first_transaction_reward_kobo,
    reference: creditRef,
    movementType: 'referral_reward',
    counterAccount: PlatformAccounts.REFERRAL_REWARDS,
    description: `Referral first-transaction reward for ${tx.reference}`,
    metadata: { referralId: referral.id, trigger: 'first_transaction', transactionReference: tx.reference },
    client,
  });
  await client.query(
    `UPDATE referral_rewards SET settled_at = now(), wallet_credit_reference = $2 WHERE id = $1`,
    [rewardRes.rows[0].id, creditRef]
  );

  await writeAudit({
    action: 'referral.reward',
    entityType: 'referral',
    entityId: referral.id,
    metadata: { trigger: 'first_transaction', transactionReference: tx.reference, amountKobo: config.first_transaction_reward_kobo },
    client,
  });
  return true;
}
