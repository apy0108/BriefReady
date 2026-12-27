import {
  apiErrorResponseSchema,
  apiInfoResponseSchema,
  healthResponseSchema,
} from '@briefready/schemas';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/index.js';

describe('BriefReady API — Phase 1 routes', () => {
  const app = createApp();

  it('GET /api/health returns HTTP 200 with expected health payload', async () => {
    const response = await app.request('/api/health', {
      method: 'GET',
      headers: { Origin: 'http://localhost:5173' },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('x-request-id')).toBeTruthy();
    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');

    const body: unknown = await response.json();
    expect(body).toEqual({
      success: true,
      message: 'BriefReady API is running',
      data: {
        status: 'healthy',
        service: 'briefready-api',
      },
    });
    expect(healthResponseSchema.safeParse(body).success).toBe(true);
  });

  it('GET /api returns HTTP 200 with API information', async () => {
    const response = await app.request('/api', { method: 'GET' });

    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    const parsed = apiInfoResponseSchema.safeParse(body);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.data.name).toBe('BriefReady API');
      expect(parsed.data.data.endpoints.health).toBe('/api/health');
    }
  });

  it('returns HTTP 404 with standard error envelope for unknown routes', async () => {
    const response = await app.request('/api/does-not-exist', { method: 'GET' });

    expect(response.status).toBe(404);
    const body: unknown = await response.json();
    const parsed = apiErrorResponseSchema.safeParse(body);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.success).toBe(false);
      expect(parsed.data.error.code).toBe('NOT_FOUND');
      expect(parsed.data.error.statusCode).toBe(404);
      expect(parsed.data.error.requestId).toBeTruthy();
    }
  });
});
