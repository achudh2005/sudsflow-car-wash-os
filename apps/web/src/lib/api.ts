import { useAuthStore } from '../stores/useAuthStore';

export function getApiBase(): string {
  return (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

async function rawFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = useAuthStore.getState().accessToken;
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const base = getApiBase();
  return fetch(`${base}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await rawFetch(path, init);
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err;
    }
    throw new ApiClientError(
      0,
      'ERR_NETWORK',
      'Cannot reach SudsFlow API server. Please check your internet connection.',
    );
  }

  if (res.status === 401 && !path.includes('/api/auth/login') && !path.includes('/api/auth/refresh')) {
    const refreshed = await useAuthStore.getState().refreshSession();
    if (refreshed) {
      res = await rawFetch(path, init);
    }
  }

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const err = json?.error ?? {
      code: 'ERR_NETWORK',
      message: 'Unable to reach SudsFlow API server.',
    };
    throw new ApiClientError(res.status, err.code, err.message, err.details);
  }
  return json.data as T;
}
