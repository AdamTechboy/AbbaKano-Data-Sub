import { type NextRequest, NextResponse } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

/**
 * Lightweight middleware: refreshes the Supabase session cookie and applies a
 * cheap page-level auth gate. Role checks (admin/agent) happen server-side in
 * layouts and route handlers — middleware only checks session existence.
 */
const PROTECTED_PREFIXES = [
  '/dashboard',
  '/wallet',
  '/transactions',
  '/referrals',
  '/agent',
  '/profile',
  '/airtime',
  '/data',
  '/electricity',
  '/tv',
  '/education',
  '/admin',
];

export async function middleware(request: NextRequest) {
  const { response, user } = await updateSession(request);

  const path = request.nextUrl.pathname;
  const needsAuth = PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
  if (needsAuth && !user) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', path);
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
