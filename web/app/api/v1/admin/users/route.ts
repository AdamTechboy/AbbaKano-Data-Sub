import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, queryOne, toInt } from '@/server/database/db';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/admin/users?q=&status=&limit=&offset= — customer directory.
 * PATCH /api/v1/admin/users — suspend/reactivate a customer account.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'users');
  if (isResponse(auth)) return auth.response;

  const params = req.nextUrl.searchParams;
  const q = params.get('q')?.trim();
  const status = params.get('status')?.trim();
  const limit = Math.min(100, Math.max(1, Number(params.get('limit')) || 25));
  const offset = Math.max(0, Number(params.get('offset')) || 0);

  const conditions: string[] = ['1=1'];
  const values: unknown[] = [];
  let idx = 1;
  if (q) {
    conditions.push(`(p.full_name ILIKE $${idx} OR p.phone ILIKE $${idx} OR p.email ILIKE $${idx} OR p.referral_code ILIKE $${idx})`);
    values.push(`%${q}%`);
    idx++;
  }
  if (status && ['active', 'suspended', 'closed'].includes(status)) {
    conditions.push(`p.status = $${idx++}`);
    values.push(status);
  }

  const res = await query(
    `SELECT p.id, p.full_name, p.phone, p.email, p.status, p.kyc_status, p.referral_code,
            p.created_at, w.balance_kobo, ap.status AS agent_status, ar.role AS admin_role
       FROM profiles p
       LEFT JOIN wallets w ON w.user_id = p.id
       LEFT JOIN agent_profiles ap ON ap.user_id = p.id
       LEFT JOIN admin_roles ar ON ar.user_id = p.id AND ar.is_active = true
      WHERE ${conditions.join(' AND ')}
      ORDER BY p.created_at DESC
      LIMIT $${idx++} OFFSET $${idx++}`,
    [...values, limit, offset]
  );

  return ok({
    users: res.rows.map((u) => ({
      id: u.id,
      fullName: u.full_name,
      phone: u.phone,
      email: u.email,
      status: u.status,
      kycStatus: u.kyc_status,
      referralCode: u.referral_code,
      createdAt: u.created_at,
      balanceKobo: toInt(u.balance_kobo),
      agentStatus: u.agent_status,
      adminRole: u.admin_role,
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req, 'users');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as { userId?: string; action?: string; reason?: string } | null;
  if (!body?.userId || !['suspend', 'reactivate'].includes(body.action || '')) {
    return fail('VALIDATION_ERROR', 'Provide userId and action (suspend|reactivate).', 422);
  }
  if (body.userId === auth.subject.user.id) {
    return fail('VALIDATION_ERROR', 'You cannot change your own account status.', 422);
  }

  const newStatus = body.action === 'suspend' ? 'suspended' : 'active';
  const updated = await query(
    `UPDATE profiles SET status = $2, updated_at = now() WHERE id = $1 RETURNING id, status`,
    [body.userId, newStatus]
  );
  if (!updated.rows[0]) return fail('NOT_FOUND', 'User not found.', 404);

  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: body.action === 'suspend' ? 'admin.user_suspend' : 'admin.user_reactivate',
    entityType: 'profile',
    entityId: body.userId,
    metadata: { reason: body.reason ?? null },
    req,
  });
  return ok({ message: `Account ${body.action === 'suspend' ? 'suspended' : 'reactivated'}.` });
}
