import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireAdmin, isResponse } from '@/server/auth/guards';
import { query } from '@/server/database/db';

export const dynamic = 'force-dynamic';

/** GET /api/v1/admin/audit-logs — audit trail with filters. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, 'audit');
  if (isResponse(auth)) return auth.response;

  const params = req.nextUrl.searchParams;
  const action = params.get('action')?.trim();
  const actor = params.get('actor')?.trim();
  const limit = Math.min(200, Math.max(1, Number(params.get('limit')) || 100));

  const conditions: string[] = ['1=1'];
  const values: unknown[] = [];
  let idx = 1;
  if (action) {
    conditions.push(`a.action ILIKE $${idx++}`);
    values.push(`%${action}%`);
  }
  if (actor) {
    conditions.push(`a.actor_user_id = $${idx++}`);
    values.push(actor);
  }

  const res = await query(
    `SELECT a.*, p.full_name AS actor_name
       FROM audit_logs a
       LEFT JOIN profiles p ON p.id = a.actor_user_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY a.created_at DESC
      LIMIT $${idx++}`,
    [...values, limit]
  );

  return ok({ logs: res.rows });
}
