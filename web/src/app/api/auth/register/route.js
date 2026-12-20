import { NextResponse } from 'next/server';
import { API_URL, AUTH_COOKIE_NAME, getAuthCookieOptions } from '@/lib/config';

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  let apiRes;
  try {
    apiRes = await fetch(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to reach the SnapNotes API server.' },
      { status: 503 }
    );
  }

  const payload = await apiRes.json().catch(() => null);
  if (!apiRes.ok) {
    return NextResponse.json(
      { error: payload?.error || 'Registration failed' },
      { status: apiRes.status }
    );
  }

  const { token, user } = payload.data;
  const response = NextResponse.json({ data: { user } }, { status: 201 });
  response.cookies.set(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
  return response;
}
