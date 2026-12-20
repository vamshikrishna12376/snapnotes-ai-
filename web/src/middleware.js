import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME } from './lib/config';

const PROTECTED_PREFIXES = ['/dashboard', '/notes'];
const AUTH_PAGES = ['/login', '/register'];

/**
 * Route guard running at the edge before pages render:
 * - Logged-out users hitting /dashboard or /notes/* are redirected to /login.
 * - Logged-in users hitting /login or /register are redirected to /dashboard.
 */
export function middleware(request) {
  const { pathname } = request.nextUrl;
  const hasToken = Boolean(request.cookies.get(AUTH_COOKIE_NAME)?.value);

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthPage = AUTH_PAGES.includes(pathname);

  if (isProtected && !hasToken) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthPage && hasToken) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/notes/:path*', '/login', '/register'],
};
