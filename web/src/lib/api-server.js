import { cookies } from 'next/headers';
import { API_URL, AUTH_COOKIE_NAME } from './config';

/**
 * Reads the JWT from the httpOnly cookie on the server.
 * Never exposed to client-side JavaScript.
 */
export async function getAuthToken() {
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_COOKIE_NAME)?.value || null;
}

/**
 * Calls the Express API from Server Components or Route Handlers,
 * automatically forwarding the JWT as an Authorization: Bearer header.
 */
export async function serverApiFetch(path, options = {}) {
  const token = await getAuthToken();
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  // Do not force Content-Type when sending FormData (fetch sets the multipart boundary).
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      cache: 'no-store',
    });
  } catch {
    return {
      ok: false,
      status: 503,
      data: null,
      error: 'Unable to reach the SnapNotes API server. Make sure the API is running.',
    };
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      data: null,
      error: payload?.error || `Request failed with status ${response.status}`,
    };
  }

  return {
    ok: true,
    status: response.status,
    data: payload?.data ?? null,
    error: null,
  };
}

/**
 * Fetches the currently authenticated user, or returns null if logged out/invalid token.
 */
export async function getCurrentUser() {
  const token = await getAuthToken();
  if (!token) return null;

  const result = await serverApiFetch('/api/auth/me');
  if (!result.ok) return null;
  return result.data?.user || null;
}
