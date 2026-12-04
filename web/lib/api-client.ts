"use client";

/**
 * Browser API client. All calls use the platform response envelope and send
 * the session cookie; POSTs include an Idempotency-Key by default.
 */

export class ApiClientError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

let keyCounter = 0;

function makeKey(): string {
  keyCounter = (keyCounter + 1) % 1_000_000;
  return `web-${Date.now()}-${keyCounter}-${Math.random().toString(36).slice(2, 10)}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (!['GET', 'HEAD'].includes(method) && !headers.has('Idempotency-Key')) {
    headers.set('Idempotency-Key', makeKey());
  }

  const res = await fetch(path, { ...init, headers, credentials: 'same-origin' });
  let payload: { success?: boolean; data?: T; error?: { code: string; message: string; details?: unknown } } | null = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok || payload?.success === false) {
    const err = payload?.error;
    throw new ApiClientError(
      err?.code || 'INTERNAL_ERROR',
      err?.message || `Request failed (${res.status})`,
      res.status,
      err?.details
    );
  }
  return (payload?.success ? payload.data : (payload as unknown as T)) as T;
}

export const api = {
  get: <T,>(path: string) => request<T>(path),
  post: <T,>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined }),
  patch: <T,>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined }),
  del: <T,>(path: string) => request<T>(path, { method: 'DELETE' }),
};

export function fieldErrorsOf(err: unknown): Record<string, string[]> | null {
  if (err instanceof ApiClientError && err.details && typeof err.details === 'object') {
    return err.details as Record<string, string[]>;
  }
  return null;
}
