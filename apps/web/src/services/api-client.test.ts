import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './api-client';

describe('Frontend API client', () => {
  it('returns connected state on a valid health response', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: 'BriefReady API is running',
          data: {
            status: 'healthy',
            service: 'briefready-api',
          },
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:8787/',
      fetchFn: mockFetch,
    });

    const result = await client.checkHealth();

    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:8787/api/health',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(result).toEqual({
      ok: true,
      status: 'connected',
      message: 'BriefReady API is running',
      service: 'briefready-api',
    });
  });

  it('returns disconnected state when fetch throws a network error', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));

    const client = createApiClient({
      baseUrl: 'http://localhost:8787',
      fetchFn: mockFetch,
    });

    const result = await client.checkHealth();

    expect(result.ok).toBe(false);
    expect(result.status).toBe('disconnected');
    expect(result.message).toContain('Failed to fetch');
  });

  it('returns disconnected state on non-2xx HTTP status', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ success: false }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:8787',
      fetchFn: mockFetch,
    });

    const result = await client.checkHealth();

    expect(result.ok).toBe(false);
    expect(result.status).toBe('disconnected');
    expect(result.message).toContain('503');
  });

  it('returns disconnected state when health payload fails schema validation', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:8787',
      fetchFn: mockFetch,
    });

    const result = await client.checkHealth();

    expect(result.ok).toBe(false);
    expect(result.status).toBe('disconnected');
    expect(result.message).toContain('unexpected health response format');
  });
});
