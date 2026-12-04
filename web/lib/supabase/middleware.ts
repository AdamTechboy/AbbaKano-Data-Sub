import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';

export interface UpdateSessionResult {
  response: NextResponse;
  user: { id: string } | null;
}

/** Refreshes the Supabase auth cookies and reports whether a session exists. */
export async function updateSession(request: NextRequest): Promise<UpdateSessionResult> {
  let response = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return { response, user: null };
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
        cookiesToSet.forEach(({ name, value }: { name: string; value: string; options?: Record<string, unknown> }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }: { name: string; value: string; options?: Record<string, unknown> }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // getUser() validates the token with the auth server (not just getUser-from-JWT).
  try {
    const { data } = await supabase.auth.getUser();
    return { response, user: data.user ? { id: data.user.id } : null };
  } catch {
    return { response, user: null };
  }
}
