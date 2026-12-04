import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { listDownlines } from '@/server/agents/service';

export const dynamic = 'force-dynamic';

/** GET /api/v1/agents/downlines — sub-agents under this agent. */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const downlines = await listDownlines(auth.subject.id);
  return ok({ downlines });
}
