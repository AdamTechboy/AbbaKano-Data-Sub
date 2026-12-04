import { query, queryOne } from '@/server/database/db';
import { writeAudit } from '@/server/security/audit';
import { NextRequest } from 'next/server';
import { generateReferralCode } from '@/server/agents/codes';

/**
 * Agent & reseller system.
 *
 * Hierarchy: Platform Administrator → Master Agent → Sub-Agent → Customer.
 * Levels live in agent_levels (admin-managed, enable/disable supported).
 * A user becomes an agent by applying; an administrator approves and assigns
 * the level + parent agent.
 */

export interface AgentProfileRow {
  id: string;
  user_id: string;
  status: 'pending' | 'approved' | 'suspended' | 'rejected';
  agent_level_id: string;
  parent_agent_id: string | null;
  business_name: string | null;
  created_at: string;
}

export async function getAgentProfile(userId: string): Promise<AgentProfileRow | null> {
  return queryOne<AgentProfileRow>(
    `SELECT id, user_id, status, agent_level_id, parent_agent_id, business_name, created_at
       FROM agent_profiles WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
}

export async function applyForAgent(opts: {
  userId: string;
  businessName: string;
  businessAddress?: string;
  req?: NextRequest;
}): Promise<AgentProfileRow> {
  const existing = await getAgentProfile(opts.userId);
  if (existing && existing.status !== 'rejected') {
    return existing;
  }

  const defaultLevelRes = await queryOne<{ id: string }>(
    `SELECT id FROM agent_levels WHERE code = 'sub_agent' AND is_active = true LIMIT 1`
  );
  const levelId =
    defaultLevelRes?.id ??
    (await queryOne<{ id: string }>(`SELECT id FROM agent_levels ORDER BY rank ASC LIMIT 1`))?.id;
  if (!levelId) throw new Error('Agent levels are not configured yet. Ask the administrator to configure them.');

  const insertRes = await query<AgentProfileRow>(
    `INSERT INTO agent_profiles (user_id, status, agent_level_id, business_name, business_address)
     VALUES ($1, 'pending', $2, $3, $4)
     ON CONFLICT (user_id) DO UPDATE
        SET status = CASE WHEN agent_profiles.status = 'rejected' THEN 'pending' ELSE agent_profiles.status END,
            business_name = $3, business_address = $4, updated_at = now()
     RETURNING id, user_id, status, agent_level_id, parent_agent_id, business_name, created_at`,
    [opts.userId, levelId, opts.businessName, opts.businessAddress ?? null]
  );

  await writeAudit({
    actorUserId: opts.userId,
    action: 'agent.apply',
    entityType: 'agent_profile',
    entityId: insertRes.rows[0].id,
    metadata: { businessName: opts.businessName },
    req: opts.req,
  });
  return insertRes.rows[0];
}

export async function agentDashboardStats(userId: string) {
  const profile = await getAgentProfile(userId);
  if (!profile) return null;

  const stats = await queryOne<{
    total_sales: string;
    total_transactions: string;
    month_sales: string;
  }>(
    `SELECT
       COALESCE(SUM(amount_kobo), 0) AS total_sales,
       COUNT(*) AS total_transactions,
       COALESCE(SUM(CASE WHEN created_at >= date_trunc('month', now()) THEN amount_kobo ELSE 0 END), 0) AS month_sales
       FROM vtu_transactions
      WHERE user_id = $1 AND status = 'successful'`,
    [userId]
  );

  const commissionTotals = await queryOne<{ total: string; pending: string; settled: string }>(
    `SELECT
       COALESCE(SUM(amount_kobo), 0) AS total,
       COALESCE(SUM(CASE WHEN status = 'pending' THEN amount_kobo ELSE 0 END), 0) AS pending,
       COALESCE(SUM(CASE WHEN status = 'settled' THEN amount_kobo ELSE 0 END), 0) AS settled
       FROM commission_entries
      WHERE beneficiary_user_id = $1`,
    [userId]
  );

  const downlines = await queryOne<{ count: string }>(
    `SELECT COUNT(*) AS count FROM agent_profiles WHERE parent_agent_id = $1`,
    [profile.id]
  );

  const level = await queryOne<{ code: string; name: string }>(
    `SELECT code, name FROM agent_levels WHERE id = $1`,
    [profile.agent_level_id]
  );

  return {
    profile: {
      ...profile,
      level: level ? { code: level.code, name: level.name } : null,
    },
    sales: {
      totalSalesKobo: Number(stats?.total_sales ?? 0),
      totalTransactions: Number(stats?.total_transactions ?? 0),
      monthSalesKobo: Number(stats?.month_sales ?? 0),
    },
    commissions: {
      totalKobo: Number(commissionTotals?.total ?? 0),
      pendingKobo: Number(commissionTotals?.pending ?? 0),
      settledKobo: Number(commissionTotals?.settled ?? 0),
    },
    downlines: Number(downlines?.count ?? 0),
  };
}

export async function listDownlines(userId: string) {
  const profile = await getAgentProfile(userId);
  if (!profile) return [];
  const res = await query(
    `SELECT ap.id, ap.status, ap.created_at, p.full_name, p.phone, al.name AS level_name
       FROM agent_profiles ap
       JOIN profiles p ON p.id = ap.user_id
       JOIN agent_levels al ON al.id = ap.agent_level_id
      WHERE ap.parent_agent_id = $1
      ORDER BY ap.created_at DESC`,
    [profile.id]
  );
  return res.rows;
}

export { generateReferralCode };
