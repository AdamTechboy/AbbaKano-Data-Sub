import { fail } from '@/server/api/response';
import { NextRequest, NextResponse } from 'next/server';
import {
  SessionUser,
  AdminIdentity,
  getSessionUser,
  getAdminIdentity,
  isBlocked,
  hasPermission,
} from '@/server/auth/session';
import { DatabaseNotConfiguredError } from '@/server/database/db';

/**
 * Guard helpers for Route Handlers. They return either the subject (happy
 * path) or a ready-to-send NextResponse (unauthenticated / forbidden).
 */

type GuardResult<T> = { subject: T } | { response: NextResponse };

export async function requireUser(req: NextRequest): Promise<GuardResult<SessionUser>> {
  let user: SessionUser | null;
  try {
    user = await getSessionUser(req);
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return { response: fail('SETUP_REQUIRED', 'Database is not configured yet.', 503) };
    }
    throw err;
  }
  if (!user) {
    return { response: fail('UNAUTHENTICATED', 'You need to sign in to continue.', 401) };
  }
  try {
    if (isBlocked(user)) {
      return {
        response: fail('FORBIDDEN', 'Your account is restricted. Contact support for assistance.', 403),
      };
    }
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return { response: fail('SETUP_REQUIRED', 'Database is not configured yet.', 503) };
    }
    throw err;
  }
  return { subject: user };
}

export async function requireAdmin(
  req: NextRequest,
  module: string
): Promise<GuardResult<{ user: SessionUser; admin: AdminIdentity }>> {
  const auth = await requireUser(req);
  if ('response' in auth) return auth;
  const admin = await getAdminIdentity(auth.subject.id);
  if (!admin) {
    return { response: fail('FORBIDDEN', 'Administrator access is required.', 403) };
  }
  if (!hasPermission(admin.role, module)) {
    return { response: fail('FORBIDDEN', 'Your administrator role cannot access this module.', 403) };
  }
  return { subject: { user: auth.subject, admin } };
}

export function isResponse<T>(x: GuardResult<T>): x is { response: NextResponse } {
  return 'response' in x;
}
