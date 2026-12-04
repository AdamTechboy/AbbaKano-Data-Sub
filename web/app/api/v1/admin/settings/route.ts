import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query } from '@/server/database/db';
import { writeAudit } from '@/server/security/audit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/admin/settings — platform settings + role directory.
 * PATCH /api/v1/admin/settings — update app_settings values.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'settings');
  if (isResponse(auth)) return auth.response;

  const settings = await query(`SELECT key, value, updated_at FROM app_settings ORDER BY key`);
  const admins = await query(
    `SELECT ar.user_id, ar.role, ar.is_active, ar.created_at, p.full_name, p.email, p.phone
       FROM admin_roles ar JOIN profiles p ON p.id = ar.user_id
      ORDER BY ar.created_at`
  );
  return ok({ settings: settings.rows, admins: admins.rows });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req, 'settings');
  if (isResponse(auth)) return auth.response;

  const body = await req.json().catch(() => null) as { settings?: Record<string, unknown> } | null;
  if (!body?.settings || typeof body.settings !== 'object') {
    return fail('VALIDATION_ERROR', 'Provide a settings object.', 422);
  }

  for (const [key, value] of Object.entries(body.settings)) {
    if (!['agents_enabled', 'referral_enabled', 'maintenance_mode'].includes(key)) {
      return fail('VALIDATION_ERROR', `Unknown setting key: ${key}`, 422);
    }
    await query(
      `INSERT INTO app_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now()`,
      [key, JSON.stringify(value)]
    );
  }

  await writeAudit({
    actorUserId: auth.subject.user.id,
    action: 'admin.settings_change',
    entityType: 'app_settings',
    entityId: null,
    metadata: { keys: Object.keys(body.settings) },
    req,
  });
  return ok({ message: 'Settings saved.' });
}
