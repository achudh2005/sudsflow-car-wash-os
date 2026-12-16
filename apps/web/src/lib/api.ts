import { useAuthStore } from '../stores/useAuthStore';

export const DEFAULT_MOBILE_API_URL = 'https://sudsflow.54.79.20.200.sslip.io';

export function isNativeCapacitorShell(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.protocol === 'capacitor:') return true;
  // Capacitor Android serves bundled assets from https://localhost (no port) in production
  return (
    window.location.hostname === 'localhost' &&
    !window.location.port &&
    !import.meta.env.DEV
  );
}

export function getApiBase(): string {
  const configured = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
  if (configured) return configured;
  if (isNativeCapacitorShell()) return DEFAULT_MOBILE_API_URL;
  return '';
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
    if (res.ok && !json) {
      throw new ApiClientError(
        res.status,
        'ERR_NON_JSON_RESPONSE',
        'API returned HTML instead of JSON. Check that the SudsFlow backend is running.',
      );
    }
    const err = json?.error ?? {
      code: 'ERR_NETWORK',
      message: 'Unable to reach SudsFlow API server.',
    };
    throw new ApiClientError(res.status, err.code, err.message, err.details);
  }
  return json.data as T;
}
