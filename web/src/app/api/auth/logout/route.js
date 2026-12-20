import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME } from '@/lib/config';

export async function POST() {
  const response = NextResponse.json({ data: { loggedOut: true } }, { status: 200 });
  response.cookies.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}
