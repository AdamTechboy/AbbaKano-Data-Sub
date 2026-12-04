import { NextResponse } from 'next/server';
import { ApiEnvelope, ApiErrorShape } from '@/server/api/errors';

/**
 * Every API response uses one envelope:
 *   success → { success: true, data }
 *   failure → { success: false, error: { code, message, details? } }
 *
 * Stack traces and database internals are NEVER serialised to clients.
 */

export function ok<T>(data: T, status = 200): NextResponse {
  const body: ApiEnvelope<T> = { success: true, data };
  return NextResponse.json(body, { status });
}

export function fail(code: string, message: string, status = 400, details?: unknown): NextResponse {
  const error: ApiErrorShape = { code, message };
  if (details !== undefined) error.details = details;
  const body: ApiEnvelope<never> = { success: false, error };
  return NextResponse.json(body, { status });
}

export function setupRequired(message: string): NextResponse {
  return fail('SETUP_REQUIRED', message, 503);
}

export function safeLogError(scope: string, err: unknown): void {
  // Server-side only logging; never returned to clients.
  if (err instanceof Error) {
    console.error(`[${scope}] ${err.name}: ${err.message}`);
  } else {
    console.error(`[${scope}]`, err);
  }
}
