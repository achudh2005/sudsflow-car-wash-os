import { Capacitor } from '@capacitor/core';
import { useAuthStore } from '../stores/useAuthStore';

export function normalizeApiUrl(url: string): string {
  const clean = url.trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  if (/^(localhost|127\.0\.0\.1|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/i.test(clean)) {
    return `http://${clean}`;
  }
  return `https://${clean}`;
}

export function getApiBase(): string {
  try {
    const custom = localStorage.getItem('sudsflow-api-url');
    if (custom && custom.trim()) {
      return normalizeApiUrl(custom);
    }
  } catch {
    // ignore
  }
  return normalizeApiUrl(import.meta.env.VITE_API_URL || '');
}

export function setApiBase(url: string): void {
  try {
    const clean = normalizeApiUrl(url);
    if (clean) {
      localStorage.setItem('sudsflow-api-url', clean);
    } else {
      localStorage.removeItem('sudsflow-api-url');
    }
  } catch {
    // ignore
  }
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
  if (!base && Capacitor.isNativePlatform()) {
    throw new ApiClientError(
      0,
      'ERR_NETWORK',
      'API Server URL is not configured. Enter your Cloud HTTPS URL or LAN PC URL (e.g. http://192.168.1.7:4000) below.',
    );
  }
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
      'Cannot reach SudsFlow API server. Check your internet/Wi-Fi and API Server URL below.',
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
      message:
        res.status === 200
          ? 'Received HTML instead of API JSON. Set your API Server URL below (e.g. https://your-api.com or http://192.168.1.7:4000).'
          : `Server returned HTTP ${res.status}. Check your API Server URL.`,
    };
    throw new ApiClientError(res.status, err.code, err.message, err.details);
  }
  return json.data as T;
}
