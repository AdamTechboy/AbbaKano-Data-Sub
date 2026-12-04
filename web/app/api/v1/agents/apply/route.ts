import { NextRequest } from 'next/server';
import { ok, fail } from '@/server/api/response';
import { requireUser, isResponse } from '@/server/auth/guards';
import { agentApplySchema } from '@/server/validation/schemas';
import { applyForAgent, getAgentProfile } from '@/server/agents/service';
import { isFeatureEnabled } from '@/server/services/catalog';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/agents/apply — current agent application status.
 * POST /api/v1/agents/apply — submit/update an agent application.
 * The agent system can be disabled by the administrator via app_settings.
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;
  const profile = await getAgentProfile(auth.subject.id);
  return ok({ profile });
}

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (isResponse(auth)) return auth.response;

  const enabled = await isFeatureEnabled('agents_enabled', true);
  if (!enabled) {
    return fail('FORBIDDEN', 'Agent registration is currently paused. Please check back later.', 403);
  }

  const body = await req.json().catch(() => null);
  const parsed = agentApplySchema.safeParse(body);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', 'Please check the highlighted fields.', 422, parsed.error.flatten().fieldErrors);
  }

  const profile = await applyForAgent({
    userId: auth.subject.id,
    businessName: parsed.data.businessName,
    businessAddress: parsed.data.businessAddress,
    req,
  });
  return ok({ profile }, 201);
}
