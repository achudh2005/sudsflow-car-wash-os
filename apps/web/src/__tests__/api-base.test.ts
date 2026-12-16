import { describe, expect, it, vi, afterEach } from 'vitest';
import { apiRequest, DEFAULT_MOBILE_API_URL, getApiBase } from '../lib/api';

describe('API Base URL & Non-JSON Login Error Handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns empty base in normal web environment and falls back to HTTPS API in Capacitor shell', () => {
    expect(getApiBase()).toBe('');
    expect(DEFAULT_MOBILE_API_URL).toMatch(/^https:\/\//);
  });

  it('throws clear ERR_NON_JSON_RESPONSE when server returns HTTP 200 HTML instead of JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html><body>Index</body></html>', { status: 200 })),
    );
    await expect(apiRequest('/api/auth/login', { method: 'POST' })).rejects.toMatchObject({
      code: 'ERR_NON_JSON_RESPONSE',
      status: 200,
    });
  });
});
