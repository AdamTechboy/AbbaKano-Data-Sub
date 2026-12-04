import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query, queryOne } from '@/server/database/db';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/admin/admins — administrator role directory (super_admin only).
 * POST /api/v1/admin/admins — grant a role to an existing user.
 * DELETE /api/v1/admin/admins?userId= — revoke a role.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'admins');
  if (isResponse(auth)) return auth.response;

  const res = await query(
    `SELECT ar.user_id, ar.role, ar.is_active, ar.created_at, p.full_name, p.email, p.phone
       FROM admin_roles ar JOIN profiles p ON p.id = ar.user_id
      ORDER BY ar.created_at`
  );
  return ok({ admins: res.rows });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, 'admins');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as { email?: string; userId?: string; role?: string } | null;
  const role = body?.role;
  if (!['super_admin', 'admin', 'support', 'finance'].includes(role || '')) {
    return fail('VALIDATION_ERROR', 'role must be super_admin, admin, support or finance.', 422);
  }

  let userId = body?.userId;
  if (!userId && body?.email) {
    const profile = await queryOne<{ id: string }>(`SELECT id FROM profiles WHERE email = $1`, [body.email.toLowerCase()]);
    if (!profile) return fail('NOT_FOUND', 'No user found with that email address.', 404);
    userId = profile.id;
  }
  if (!userId) return fail('VALIDATION_ERROR', 'Provide userId or email.', 422);

  const exists = await queryOne(`SELECT user_id FROM profiles WHERE id = $1`, [userId]);
  if (!exists) return fail('NOT_FOUND', 'User not found.', 404);

  await query(
    `INSERT INTO admin_roles (user_id, role, granted_by, is_active)
     VALUES ($1, $2, $3, true)
     ON CONFLICT (user_id) DO UPDATE SET role = $2, granted_by = $3, is_active = true, updated_at = now()`,
    [userId, role, auth.subject.user.id]
  );

  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.role_change',
    entityType: 'admin_role',
    entityId: userId,
    metadata: { role, action: 'grant' },
    req,
  });
  return ok({ message: 'Administrator role granted.' }, 201);
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req, 'admins');
  if (isResponse(auth)) return auth.response;

  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId) return fail('VALIDATION_ERROR', 'userId is required.', 422);
  if (userId === auth.subject.user.id) {
    return fail('VALIDATION_ERROR', 'You cannot revoke your own administrator role.', 422);
  }

  await query(`UPDATE admin_roles SET is_active = false, updated_at = now() WHERE user_id = $1`, [userId]);
  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.role_change',
    entityType: 'admin_role',
    entityId: userId,
    metadata: { action: 'revoke' },
    req,
  });
  return ok({ message: 'Administrator role revoked.' });
}
