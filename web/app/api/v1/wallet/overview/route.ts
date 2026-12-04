import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { getWallet, getRecentTransactions } from '@/server/wallet/wallet-service';
import { toInt } from '@/server/database/db';
import { queryOne } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/wallet/overview
 * One call for the mobile dashboard: balance, recent wallet movements
 * (unified), pending purchase count and referral earnings.
 *
 * NOTE: statuses come straight from the database. A pending transaction is
 * reported as PENDING — the client must never "upgrade" it.
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;
  const userId = auth.subject.id;

  const wallet = await getWallet(userId);
  const movements = await getRecentTransactions(userId, 100);

  const pendingCount = await queryOne<{ count: string }>(
    `SELECT COUNT(*) AS count FROM vtu_transactions WHERE user_id = $1 AND status = 'pending'`,
    [userId]
  );

  const referralEarnings = await queryOne<{ total: string }>(
    `SELECT COALESCE(SUM(amount_kobo), 0) AS total
       FROM wallet_transactions
      WHERE user_id = $1 AND movement_type = 'referral_reward' AND status = 'successful'`,
    [userId]
  );
  const commissionEarnings = await queryOne<{ total: string }>(
    `SELECT COALESCE(SUM(amount_kobo), 0) AS total
       FROM wallet_transactions
      WHERE user_id = $1 AND movement_type = 'commission' AND status = 'successful'`,
    [userId]
  );

  return ok({
    balanceKobo: toInt(wallet?.balance_kobo ?? 0),
    pendingTransactions: Number(pendingCount?.count ?? 0),
    referralEarningsKobo: Number(referralEarnings?.total ?? 0),
    commissionEarningsKobo: Number(commissionEarnings?.total ?? 0),
    transactions: movements.map((m) => ({
      id: m.id,
      direction: m.direction,
      type: m.movement_type,
      amountKobo: toInt(m.amount_kobo),
      balanceAfterKobo: toInt(m.balance_after_kobo),
      reference: m.reference,
      description: m.description,
      status: m.status,
      createdAt: m.created_at,
      metadata: m.metadata ?? {},
    })),
  });
}
