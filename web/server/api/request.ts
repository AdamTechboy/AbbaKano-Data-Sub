import { NextRequest } from 'next/server';

/** Minimal request context used by the withApi wrapper and audit logging. */

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

export function getUserAgent(req: NextRequest): string {
  return (req.headers.get('user-agent') || 'unknown').slice(0, 250);
}

/** Rate limit scope key: ip + optional user identity + route bucket. */
export function rateLimitKey(req: NextRequest, bucket: string, userId?: string): string {
  return `${bucket}:${userId || getClientIp(req)}`;
}

export function readJson<T>(req: NextRequest): Promise<T> {
  return req.json().catch(() => {
    throw new Error('Request body must be valid JSON');
  });
}
