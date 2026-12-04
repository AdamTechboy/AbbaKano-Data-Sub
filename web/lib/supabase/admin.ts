import { createClient as createSupabaseClient, SupabaseClient } from '@supabase/supabase-js';
import { env, configStatus } from '@/server/config/env';

let cached: SupabaseClient | null = null;

/**
 * Service-role Supabase client (SERVER-ONLY).
 *
 * Used to verify mobile Bearer tokens and perform trusted administrative
 * operations. The service-role key bypasses RLS — access through this client
 * must always be guarded by requireUser/requireAdmin checks.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (!configStatus.supabaseAdmin || !configStatus.supabase) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  }
  if (!cached) {
    cached = createSupabaseClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return cached;
}
