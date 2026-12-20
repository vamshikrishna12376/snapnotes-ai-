// Centralized constants shared across Next.js Server Components and Route Handlers.
export const API_URL = (process.env.API_URL || 'http://localhost:5000').replace(/\/+$/, '');
export const PUBLIC_API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.API_URL ||
  'http://localhost:5000'
).replace(/\/+$/, '');

export const AUTH_COOKIE_NAME = 'snapnotes_token';

// Cookie options keep the JWT completely inaccessible to browser JavaScript (httpOnly).
export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 days (matches API JWT_EXPIRES_IN default)
  };
}
