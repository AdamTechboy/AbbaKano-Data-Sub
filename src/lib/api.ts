import { Platform } from 'react-native';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';

/**
 * REST API client for the AbbaKano platform backend (web/app/api/v1).
 *
 * - Base URL comes from EXPO_PUBLIC_API_URL. The old hardcoded Render
 *   fallback has been REMOVED: production builds without EXPO_PUBLIC_API_URL
 *   fail fast with a readable configuration error instead of calling a
 *   foreign server.
 * - Authentication uses the Supabase session access token (Bearer header);
 *   the session is refreshed automatically by the Supabase client.
 * - Every mutation sends an Idempotency-Key so network retries can never
 *   double-charge a purchase.
 */

const DEFAULT_DEV_URL = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? DEFAULT_DEV_URL : '')
).replace(/\/$/, '');

export function isApiConfigured(): boolean {
  return API_URL.length > 0;
}

export function getApiConfigError(): string | null {
  if (!isSupabaseConfigured()) {
    return 'Supabase environment variables are missing for this build.';
  }
  if (!isApiConfigured()) {
    return 'EXPO_PUBLIC_API_URL is missing for this production build. Add it in eas.json secrets or app settings.';
  }
  return null;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;

  constructor(message: string, status: number, code?: string, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

let idemCounter = 0;

export function createIdempotencyKey(): string {
  idemCounter = (idemCounter + 1) % 1_000_000;
  const randomPart =
    Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
  return `mob-${Date.now()}-${idemCounter}-${randomPart}`;
}

export async function getAuthToken(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

export async function apiRequest<T = any>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  if (!isApiConfigured()) {
    throw new ApiError(getApiConfigError() || 'API URL is not configured.', 0, 'API_NOT_CONFIGURED');
  }

  const method = (init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers);

  headers.set('X-Client-Platform', Platform.OS);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = await getAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && !headers.has('Idempotency-Key')) {
    headers.set('Idempotency-Key', createIdempotencyKey());
  }

  const endpoint = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${API_URL}${endpoint}`, { ...init, headers });

  const contentType = response.headers.get('content-type') || '';
  let payload: any;
  if (contentType.includes('application/json')) {
    payload = await response.json().catch(() => ({}));
  } else {
    payload = await response.text();
  }

  if (!response.ok) {
    // Platform envelope: { success:false, error:{ code, message, details? } }
    const envelopeError = payload?.error;
    const message =
      (typeof envelopeError?.message === 'string' && envelopeError.message) ||
      (typeof payload?.message === 'string' && payload.message) ||
      (typeof payload === 'string' && payload.length > 0 ? payload : '') ||
      `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, envelopeError?.code, payload);
  }

  return payload as T;
}

/** Unwraps the platform envelope ({ success, data }) when present. */
export async function apiData<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const payload = await apiRequest<{ success?: boolean; data?: T } | T>(path, init);
  if (payload && typeof payload === 'object' && 'success' in (payload as any)) {
    const envelope = payload as { success: boolean; data?: T };
    if (envelope.success && envelope.data !== undefined) return envelope.data;
    // success: true with no data — return as-is
  }
  return payload as T;
}

export const api = {
  get: <T = any>(path: string, init?: RequestInit) => apiRequest<T>(path, { ...init, method: 'GET' }),
  getData: <T = any>(path: string, init?: RequestInit) => apiData<T>(path, { ...init, method: 'GET' }),

  post: <T = any>(path: string, body?: any, init?: RequestInit) =>
    apiRequest<T>(path, {
      ...init,
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  postData: <T = any>(path: string, body?: any, init?: RequestInit) =>
    apiData<T>(path, {
      ...init,
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),

  patch: <T = any>(path: string, body?: any, init?: RequestInit) =>
    apiRequest<T>(path, {
      ...init,
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  patchData: <T = any>(path: string, body?: any, init?: RequestInit) =>
    apiData<T>(path, {
      ...init,
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),

  put: <T = any>(path: string, body?: any, init?: RequestInit) =>
    apiRequest<T>(path, {
      ...init,
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  putData: <T = any>(path: string, body?: any, init?: RequestInit) =>
    apiData<T>(path, {
      ...init,
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),

  delete: <T = any>(path: string, init?: RequestInit) =>
    apiRequest<T>(path, { ...init, method: 'DELETE' }),
};
