const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly data?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let inMemoryUserToken: string | null = null;
let inMemoryAdminToken: string | null = null;

const refreshInFlight: Record<
  'user' | 'admin',
  Promise<{ token: string | null; errorStatus?: number; errorMessage?: string }> | null
> = {
  user: null,
  admin: null,
};

export function setAccessToken(scope: 'user' | 'admin', token: string | null) {
  if (scope === 'admin') {
    inMemoryAdminToken = token;
  } else {
    inMemoryUserToken = token;
  }
}

export function getAccessToken(scope: 'user' | 'admin'): string | null {
  return scope === 'admin' ? inMemoryAdminToken : inMemoryUserToken;
}

async function refreshSession(
  scope: 'user' | 'admin',
): Promise<{ token: string | null; errorStatus?: number; errorMessage?: string }> {
  if (refreshInFlight[scope]) {
    return refreshInFlight[scope];
  }

  refreshInFlight[scope] = (async () => {
    try {
      const endpoint = scope === 'admin' ? '/admin/auth/session' : '/auth/session';
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          setAccessToken(scope, null);
        }
        return { token: null, errorStatus: res.status, errorMessage: res.statusText };
      }
      const data = (await res.json()) as {
        authenticated?: boolean;
        accessToken?: string | null;
      };
      if (data.authenticated && data.accessToken) {
        setAccessToken(scope, data.accessToken);
        return { token: data.accessToken };
      }
      setAccessToken(scope, null);
      return { token: null, errorStatus: 401, errorMessage: 'Authentication required' };
    } catch (err) {
      return {
        token: null,
        errorStatus: 503,
        errorMessage: err instanceof Error ? err.message : 'Unable to reach API server',
      };
    } finally {
      refreshInFlight[scope] = null;
    }
  })();

  return refreshInFlight[scope];
}

function parseJsonSafe(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'message' in payload) {
    const raw = (payload as { message?: unknown }).message;
    if (Array.isArray(raw)) return raw.join(', ');
    if (raw !== undefined && raw !== null) return String(raw);
  }
  return fallback || 'Request failed';
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { scope?: 'user' | 'admin' | 'public' } = {},
): Promise<T> {
  const { scope = 'user', headers, ...rest } = options;
  let token = scope === 'public' ? null : getAccessToken(scope);

  if (!token && scope !== 'public') {
    const refreshed = await refreshSession(scope);
    if (!refreshed.token) {
      throw new ApiError(
        refreshed.errorMessage || 'Authentication required',
        refreshed.errorStatus || 401,
      );
    }
    token = refreshed.token;
  }

  const isFormData = typeof FormData !== 'undefined' && rest.body instanceof FormData;
  const buildHeaders = (bearer: string | null): Record<string, string> => ({
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(headers as Record<string, string> | undefined),
    ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
  });

  let targetRes = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: buildHeaders(token),
    credentials: 'include',
  });

  if (targetRes.status === 401 && scope !== 'public') {
    const refreshed = await refreshSession(scope);
    if (refreshed.token) {
      targetRes = await fetch(`${API_BASE}${path}`, {
        ...rest,
        headers: buildHeaders(refreshed.token),
        credentials: 'include',
      });
    }
  }

  const text = await targetRes.text();
  const payload = parseJsonSafe(text);

  if (!targetRes.ok) {
    throw new ApiError(
      extractErrorMessage(payload, targetRes.statusText),
      targetRes.status,
      payload,
    );
  }

  return payload as T;
}

export async function apiBlobFetch(
  path: string,
  scope: 'user' | 'admin' = 'user',
): Promise<Blob> {
  let token = getAccessToken(scope);
  if (!token) {
    const refreshed = await refreshSession(scope);
    if (!refreshed.token) {
      throw new ApiError(
        refreshed.errorMessage || 'Authentication required',
        refreshed.errorStatus || 401,
      );
    }
    token = refreshed.token;
  }

  let res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
  });

  if (res.status === 401) {
    const refreshed = await refreshSession(scope);
    if (refreshed.token) {
      res = await fetch(`${API_BASE}${path}`, {
        headers: { Authorization: `Bearer ${refreshed.token}` },
        credentials: 'include',
      });
    }
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const payload = parseJsonSafe(text);
    throw new ApiError(extractErrorMessage(payload, res.statusText), res.status, payload);
  }

  return res.blob();
}
