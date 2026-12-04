import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { updateProfileSchema } from '@/server/validation/schemas';
import { query, queryOne } from '@/server/database/db';
import { getAdminIdentity } from '@/server/auth/session';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/profile — profile + platform role + agent status for the caller.
 * PATCH /api/v1/profile — update approved profile fields only.
 *
 * NOTE: roles are NEVER taken from user_metadata. The platform role comes from
 * the admin_roles table; frontend profile edits can never grant admin access.
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;
  const u = auth.subject;

  const admin = await getAdminIdentity(u.id);
  const agent = await queryOne<{ status: string; business_name: string | null }>(
    `SELECT status, business_name FROM agent_profiles WHERE user_id = $1 LIMIT 1`,
    [u.id]
  );
  const referralStats = await queryOne<{ count: string }>(
    `SELECT COUNT(*) AS count FROM referrals WHERE referrer_user_id = $1`,
    [u.id]
  );

  return ok({
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    status: u.status,
    kycStatus: u.kycStatus,
    referralCode: u.referralCode,
    referralCount: Number(referralStats?.count ?? 0),
    platformRole: admin ? admin.role : 'customer',
    agentStatus: agent?.status ?? null,
    agentBusinessName: agent?.business_name ?? null,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', 'Please check the highlighted fields.', 422, parsed.error.flatten().fieldErrors);
  }

  const { fullName, phone, email } = parsed.data;
  if (email) {
    const taken = await queryOne(`SELECT id FROM profiles WHERE email = $1 AND id <> $2`, [email, auth.subject.id]);
    if (taken) return fail('CONFLICT', 'That email address is already in use.', 409);
  }
  if (phone) {
    const taken = await queryOne(`SELECT id FROM profiles WHERE phone = $1 AND id <> $2`, [phone, auth.subject.id]);
    if (taken) return fail('CONFLICT', 'That phone number is already in use.', 409);
  }

  await query(
    `UPDATE profiles SET
        full_name = COALESCE($2, full_name),
        phone = COALESCE($3, phone),
        email = COALESCE($4, email),
        updated_at = now()
      WHERE id = $1`,
    [auth.subject.id, fullName ?? null, phone ?? null, email ?? null]
  );

  await writeAudit({
    actorUserId: auth.subject.id,
    action: 'profile.update',
    entityType: 'profile',
    entityId: auth.subject.id,
    metadata: { fields: Object.keys(parsed.data) },
    req,
  });
  return ok({ message: 'Profile updated.' });
}
