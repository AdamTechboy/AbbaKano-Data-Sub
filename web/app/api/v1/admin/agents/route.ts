import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, queryOne } from '@/server/database/db';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/admin/agents?status= — agent applications & directory.
 * PATCH /api/v1/admin/agents — approve/suspend/set level/set parent.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'agents');
  if (isResponse(auth)) return auth.response;

  const status = req.nextUrl.searchParams.get('status')?.trim();
  const conditions: string[] = ['1=1'];
  const values: unknown[] = [];
  if (status && ['pending', 'approved', 'suspended', 'rejected'].includes(status)) {
    conditions.push('ap.status = $1');
    values.push(status);
  }

  const res = await query(
    `SELECT ap.id, ap.user_id, ap.status, ap.business_name, ap.business_address,
            ap.created_at, ap.approved_at,
            p.full_name, p.phone, p.email,
            al.code AS level_code, al.name AS level_name,
            parent.user_id AS parent_user_id, pp.full_name AS parent_name
       FROM agent_profiles ap
       JOIN profiles p ON p.id = ap.user_id
       JOIN agent_levels al ON al.id = ap.agent_level_id
       LEFT JOIN agent_profiles parent ON parent.id = ap.parent_agent_id
       LEFT JOIN profiles pp ON pp.id = parent.user_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY ap.created_at DESC
      LIMIT 200`,
    values
  );

  const levels = await query(`SELECT id, code, name, rank, is_active FROM agent_levels ORDER BY rank`);
  const agentsForParent = await query(
    `SELECT ap.id, ap.user_id, p.full_name FROM agent_profiles ap JOIN profiles p ON p.id = ap.user_id
      WHERE ap.status = 'approved' ORDER BY p.full_name LIMIT 200`
  );

  return ok({
    agents: res.rows,
    levels: levels.rows,
    possibleParents: agentsForParent.rows,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req, 'agents');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as {
    agentProfileId?: string;
    action?: 'approve' | 'suspend' | 'reject' | 'set_level' | 'set_parent';
    levelId?: string;
    parentAgentProfileId?: string | null;
    reason?: string;
  } | null;

  if (!body?.agentProfileId || !body.action) {
    return fail('VALIDATION_ERROR', 'Provide agentProfileId and action.', 422);
  }

  const current = await queryOne<{ user_id: string; status: string }>(
    `SELECT user_id, status FROM agent_profiles WHERE id = $1`,
    [body.agentProfileId]
  );
  if (!current) return fail('NOT_FOUND', 'Agent profile not found.', 404);

  if (body.action === 'set_level') {
    if (!body.levelId) return fail('VALIDATION_ERROR', 'levelId is required.', 422);
    await query(
      `UPDATE agent_profiles SET agent_level_id = $2, updated_at = now() WHERE id = $1`,
      [body.agentProfileId, body.levelId]
    );
  } else if (body.action === 'set_parent') {
    if (body.parentAgentProfileId) {
      if (body.parentAgentProfileId === body.agentProfileId) {
        return fail('VALIDATION_ERROR', 'An agent cannot be its own parent.', 422);
      }
      const parent = await queryOne<{ id: string; status: string }>(
        `SELECT id, status FROM agent_profiles WHERE id = $1`,
        [body.parentAgentProfileId]
      );
      if (!parent || parent.status !== 'approved') {
        return fail('VALIDATION_ERROR', 'The parent agent must exist and be approved.', 422);
      }
      await query(`UPDATE agent_profiles SET parent_agent_id = $2, updated_at = now() WHERE id = $1`, [body.agentProfileId, body.parentAgentProfileId]);
      await query(
        `INSERT INTO agent_relationships (agent_profile_id, parent_profile_id)
         VALUES ($1, $2)`,
        [body.agentProfileId, body.parentAgentProfileId]
      );
    } else {
      await query(`UPDATE agent_profiles SET parent_agent_id = NULL, updated_at = now() WHERE id = $1`, [body.agentProfileId]);
    }
  } else {
    const statusMap: Record<string, string> = { approve: 'approved', suspend: 'suspended', reject: 'rejected' };
    const newStatus = statusMap[body.action];
    await query(
      `UPDATE agent_profiles
          SET status = $2,
              approved_at = CASE WHEN $2 = 'approved' THEN now() ELSE approved_at END,
              updated_at = now()
        WHERE id = $1`,
      [body.agentProfileId, newStatus]
    );
  }

  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: body.action === 'approve' ? 'admin.agent_approve' : body.action === 'suspend' ? 'admin.agent_suspend' : 'admin.agent_level_change',
    entityType: 'agent_profile',
    entityId: body.agentProfileId,
    metadata: { action: body.action, levelId: body.levelId, reason: body.reason ?? null },
    req,
  });
  return ok({ message: 'Agent profile updated.' });
}
