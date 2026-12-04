import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase client for the mobile app.
 *
 * Credentials MUST come from environment variables (EXPO_PUBLIC_*). The old
 * hardcoded external project fallback has been REMOVED — a missing
 * configuration now produces an explicit error instead of silently pointing
 * at a foreign project.
 */

function clean(value: string | undefined): string {
  return typeof value === 'string' ? value.replace(/^[=\s]+|[=\s]+$/g, '').trim() : '';
}

// Static env access keeps the Expo lint rule (expo/no-dynamic-env-var) happy
// and lets Metro inline the values at build time.
const supabaseUrl = clean(process.env.EXPO_PUBLIC_SUPABASE_URL);
const supabasePublishableKey = clean(process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

let configError: string | null = null;
if (!supabaseUrl || !supabasePublishableKey) {
  configError =
    'Supabase is not configured for this build. Set EXPO_PUBLIC_SUPABASE_URL and ' +
    'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example) and rebuild the app.';
  console.warn('[abbakano]', configError);
}

const storage = {
  getItem: (key: string) => {
    if (Platform.OS === 'web' && typeof window === 'undefined') return Promise.resolve<string | null>(null);
    return AsyncStorage.getItem(key);
  },
  setItem: (key: string, value: string) => AsyncStorage.setItem(key, value),
  removeItem: (key: string) => AsyncStorage.removeItem(key),
};

export const isSupabaseConfigured = (): boolean => configError === null;
export const getSupabaseConfigError = (): string | null => configError;

let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!client) {
    if (configError) throw new Error(configError);
    client = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        storage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

// Proxy keeps the existing `supabase.auth.…` call sites working while making
// creation lazy (so a missing config throws a readable error at call time,
// not at import time).
export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop, receiver) {
    const c = getClient() as unknown as Record<string | symbol, unknown>;
    const value = c[prop];
    if (typeof value === 'function') {
      return value.bind(c);
    }
    return value ?? Reflect.get(c as object, prop, receiver);
  },
});

function isTechnicalError(msg: string): boolean {
  const lower = msg.toLowerCase();
  if (
    lower.includes('already') ||
    lower.includes('exist') ||
    lower.includes('registered') ||
    lower.includes('duplicate') ||
    lower.includes('taken') ||
    lower.includes('invalid') ||
    lower.includes('incorrect')
  ) {
    return false;
  }
  return (
    lower.includes('module not found') ||
    lower.includes('esm.sh') ||
    lower.includes('non-2xx status code') ||
    lower.includes('functionshttperror') ||
    lower.includes('deno') ||
    lower.includes('import(') ||
    lower.includes('internal server error') ||
    lower.includes('referenceerror') ||
    lower.includes('syntaxerror')
  );
}

export async function extractFunctionError(error: unknown, fallback = 'Operation failed. Please try again.'): Promise<string> {
  if (!error) return fallback;
  const anyErr = error as any;
  const context = anyErr?.context;
  if (context) {
    try {
      let payload: any = null;
      if (typeof context.json === 'function') {
        try {
          payload = typeof context.clone === 'function'
            ? await context.clone().json()
            : await context.json();
        } catch {
          payload = await context.json().catch(() => null);
        }
      }
      if (payload) {
        const msg = payload.message || payload.error;
        if (typeof msg === 'string' && msg.trim() && !isTechnicalError(msg)) {
          return msg;
        }
      }
    } catch {}

    try {
      if (typeof context.text === 'function') {
        let text: string | null = null;
        try {
          text = typeof context.clone === 'function'
            ? await context.clone().text()
            : await context.text();
        } catch {
          text = await context.text().catch(() => null);
        }
        if (text && typeof text === 'string' && !isTechnicalError(text)) {
          try {
            const parsed = JSON.parse(text);
            const msg = parsed?.message || parsed?.error;
            if (typeof msg === 'string' && !isTechnicalError(msg)) return msg;
          } catch {}
          return text;
        }
      }
    } catch {}
  }
  if (typeof anyErr.message === 'string' && !isTechnicalError(anyErr.message)) {
    return anyErr.message;
  }
  return fallback;
}
