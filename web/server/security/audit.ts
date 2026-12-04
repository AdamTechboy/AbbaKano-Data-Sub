import { query } from '@/server/database/db';
import { getClientIp, getUserAgent } from '@/server/api/request';
import { NextRequest } from 'next/server';

/**
 * Audit trail. Every administrative action and sensitive mutation writes an
 * audit_logs row. Writes are best-effort: an audit failure is logged but must
 * not corrupt the primary operation's error path.
 */

export type AuditAction =
  | 'auth.register'
  | 'auth.login_failed'
  | 'profile.update'
  | 'profile.delete'
  | 'pin.set'
  | 'pin.change'
  | 'wallet.fund_init'
  | 'wallet.credit'
  | 'wallet.admin_adjustment'
  | 'purchase.create'
  | 'purchase.success'
  | 'purchase.failed'
  | 'purchase.refund'
  | 'purchase.reconciled'
  | 'admin.user_suspend'
  | 'admin.user_reactivate'
  | 'admin.agent_approve'
  | 'admin.agent_suspend'
  | 'admin.agent_level_change'
  | 'admin.catalog_change'
  | 'admin.pricing_change'
  | 'admin.commission_rule_change'
  | 'admin.commission_settle'
  | 'admin.commission_reverse'
  | 'admin.refund'
  | 'admin.withdrawal_review'
  | 'admin.settings_change'
  | 'admin.role_change'
  | 'referral.reward';

export async function writeAudit(entry: {
  actorUserId?: string | null;
  action: AuditAction | string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  req?: NextRequest;
  client?: { query: (sql: string, params: unknown[]) => Promise<unknown> } | null;
}): Promise<void> {
  const sql = `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata, ip_address, user_agent)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`;
  const params = [
    entry.actorUserId ?? null,
    entry.action,
    entry.entityType ?? null,
    entry.entityId ?? null,
    entry.metadata ? JSON.stringify(entry.metadata) : null,
    entry.req ? getClientIp(entry.req) : null,
    entry.req ? getUserAgent(entry.req) : null,
  ];
  try {
    if (entry.client) {
      await entry.client.query(sql, params);
    } else {
      await query(sql, params);
    }
  } catch (err) {
    console.error('[audit] failed to persist audit entry:', err instanceof Error ? err.message : err);
  }
}
