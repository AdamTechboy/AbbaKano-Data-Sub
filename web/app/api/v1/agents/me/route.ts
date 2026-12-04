import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { agentDashboardStats } from '@/server/agents/service';

export const dynamic = 'force-dynamic';

/** GET /api/v1/agents/me — agent dashboard statistics. */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const stats = await agentDashboardStats(auth.subject.id);
  if (!stats) {
    return fail('NOT_FOUND', 'You have not applied to become an agent yet.', 404);
  }
  return ok(stats);
}
