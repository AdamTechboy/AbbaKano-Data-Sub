import { type NextRequest, NextResponse } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

/**
 * Middleware refreshes Supabase cookies and applies a lightweight session gate.
 * Admin authorization is checked separately by the protected admin layout and
 * every admin API handler.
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

  // The admin login page must remain reachable without an existing session.
  const isAdminLogin = path === '/admin/login' || path.startsWith('/admin/login/');
  const needsAuth = !isAdminLogin && PROTECTED_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );

  if (needsAuth && !user) {
    const url = request.nextUrl.clone();
    url.pathname = path === '/admin' || path.startsWith('/admin/')
      ? '/admin/login'
      : '/login';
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
