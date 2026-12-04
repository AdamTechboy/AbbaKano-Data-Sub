import { createBrowserClient } from '@supabase/ssr';

/** Browser-side Supabase client (publishable key only — safe for the client). */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  );
}
