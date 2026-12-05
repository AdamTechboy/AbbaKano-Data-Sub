import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, queryOne, toInt } from '@/server/database/db';
import { DatabaseNotConfiguredError } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/admin/stats — dashboard overview aggregates.
 *
 * Queries are intentionally aligned to the existing live Supabase schema.
 * Amounts in that schema are stored as NGN numeric values; this API preserves
 * the frontend's existing kobo-based response contract by converting at read
 * time. No writes or schema changes are performed here.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'stats');
  if (isResponse(auth)) return auth.response;

  try {
    const users = await queryOne<{ total: string; active: string; suspended: string }>(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE status = 'active') AS active,
              COUNT(*) FILTER (WHERE status = 'suspended') AS suspended
         FROM profiles`
    );
    const agents = await queryOne<{ total: string; active: string }>(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE is_active = true) AS active
         FROM agent_profiles`
    );
    const wallets = await queryOne<{ total: string }>(
      `SELECT COALESCE(SUM(balance) * 100, 0) AS total FROM wallets`
    );
    const transactions = await queryOne<{
      total: string; successful: string; pending: string; failed: string; volume: string;
    }>(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE status = 'successful') AS successful,
              COUNT(*) FILTER (WHERE status IN ('pending', 'processing')) AS pending,
              COUNT(*) FILTER (WHERE status = 'failed') AS failed,
              COALESCE(SUM(amount) FILTER (WHERE status = 'successful') * 100, 0) AS volume
         FROM vtu_transactions`
    );
    const commissions = await queryOne<{ total: string; pending: string }>(
      `SELECT COALESCE(SUM(amount) * 100, 0) AS total,
              COALESCE(SUM(amount) FILTER (WHERE status = 'pending') * 100, 0) AS pending
         FROM commission_entries`
    );
    const referralRewards = await queryOne<{ total: string }>(
      `SELECT COALESCE(SUM(reward_amount) FILTER (WHERE status = 'rewarded') * 100, 0) AS total
         FROM referrals`
    );
    const deposits = await queryOne<{ total: string; count: string }>(
      `SELECT COALESCE(SUM(amount) FILTER (WHERE status = 'successful') * 100, 0) AS total,
              COUNT(*) FILTER (WHERE status = 'successful') AS count
         FROM payment_transactions`
    );

    const daily = await query<{ day: string; count: string; volume: string }>(
      `SELECT date_trunc('day', created_at)::date::text AS day,
              COUNT(*) AS count,
              COALESCE(SUM(amount) FILTER (WHERE status = 'successful') * 100, 0) AS volume
         FROM vtu_transactions
        WHERE created_at >= now() - interval '14 days'
        GROUP BY 1 ORDER BY 1`
    );

    const recent = await query(
      `SELECT t.id, t.reference, t.service_type, t.amount, t.status, t.created_at,
              p.full_name, p.phone
         FROM vtu_transactions t
         JOIN profiles p ON p.id = t.user_id
        ORDER BY t.created_at DESC
        LIMIT 10`
    );

    return ok({
      users: {
        total: Number(users?.total ?? 0),
        active: Number(users?.active ?? 0),
        suspended: Number(users?.suspended ?? 0),
      },
      agents: {
        total: Number(agents?.total ?? 0),
        active: Number(agents?.active ?? 0),
        // The live schema has no agent application-status field.
        pendingApproval: 0,
      },
      wallet: { totalBalanceKobo: toInt(wallets?.total ?? 0) },
      transactions: {
        total: Number(transactions?.total ?? 0),
        successful: Number(transactions?.successful ?? 0),
        pending: Number(transactions?.pending ?? 0),
        failed: Number(transactions?.failed ?? 0),
        volumeKobo: toInt(transactions?.volume ?? 0),
      },
      commissions: {
        totalKobo: toInt(commissions?.total ?? 0),
        pendingKobo: toInt(commissions?.pending ?? 0),
      },
      referralRewardsKobo: toInt(referralRewards?.total ?? 0),
      deposits: {
        successfulCount: Number(deposits?.count ?? 0),
        totalKobo: toInt(deposits?.total ?? 0),
      },
      // Withdrawals are not represented by a table in the current live schema.
      withdrawals: { pendingCount: 0, pendingKobo: 0 },
      dailyActivity: daily.rows.map((d) => ({
        day: d.day,
        count: Number(d.count),
        volumeKobo: toInt(d.volume),
      })),
      recentTransactions: recent.rows.map((r) => ({
        id: r.id,
        reference: r.reference,
        type: r.service_type,
        amountKobo: Math.round(Number(r.amount) * 100),
        status: r.status,
        createdAt: r.created_at,
        customerName: r.full_name,
        customerPhone: r.phone,
      })),
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return fail('SETUP_REQUIRED', 'The admin dashboard requires database configuration.', 503);
    }
    console.error('[admin.stats]', err instanceof Error ? err.message : err);
    return fail('INTERNAL_ERROR', 'Could not load dashboard statistics.', 500);
  }
}
