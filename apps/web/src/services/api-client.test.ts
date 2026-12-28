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

  it.each([
    [
      'LLM_UNAVAILABLE',
      503,
      'Gemini is temporarily experiencing high demand. Please try again shortly.',
    ],
    ['LLM_RATE_LIMITED', 429, 'API request limit reached. Please try again later.'],
    ['LLM_TIMEOUT', 504, 'The analysis request exceeded its time limit.'],
    [
      'LLM_AUTH_ERROR',
      502,
      'AI service authentication or permission error. Please check the backend configuration.',
    ],
    ['LLM_INCOMPLETE_RESPONSE', 502, 'The AI response was incomplete. Please try again.'],
    ['LLM_BLOCKED_RESPONSE', 502, 'The request could not be processed by the AI service.'],
    ['LLM_INVALID_JSON', 502, 'The AI returned an invalid structured response.'],
    [
      'LLM_SCHEMA_VALIDATION_ERROR',
      502,
      'The AI response did not match the expected data structure.',
    ],
    [
      'LLM_NOT_CONFIGURED',
      503,
      'AI analysis service is not configured. Missing GEMINI_API_KEY on the backend.',
    ],
  ])('maps backend %s (%i) to a meaningful user message', async (code, statusCode, expected) => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code,
            message: expected,
            statusCode,
          },
        }),
        { status: statusCode, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const client = createApiClient({ baseUrl: 'http://localhost:8787', fetchFn: mockFetch });

    await expect(
      client.understandProject({
        projectRequest: 'Build a simple bookmark manager for solo designers.',
        analysisMode: 'essential',
      }),
    ).rejects.toMatchObject({
      code,
      statusCode,
      message: expected,
    });
  });

  it('aborts with friendly 504 error when frontend timeout elapses', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:8787',
      requestTimeoutMs: 25,
      fetchFn: mockFetch,
    });

    await expect(
      client.understandProject({
        projectRequest: 'Build a simple bookmark manager for solo designers.',
        analysisMode: 'essential',
      }),
    ).rejects.toMatchObject({
      code: 'LLM_TIMEOUT',
      statusCode: 504,
      message: 'The analysis request exceeded its time limit.',
    });
  });

  it('uses separate deepRequestTimeoutMs for Stage 2 discovery requests', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:8787',
      requestTimeoutMs: 5_000,
      deepRequestTimeoutMs: 25,
      fetchFn: mockFetch,
    });

    await expect(
      client.discoverRequirements({
        originalRequest: 'Build a simple bookmark manager for solo designers.',
        projectContext: {
          projectTitle: 'Bookmark Manager',
          projectType: 'Web application',
          domain: 'Productivity',
          subdomain: null,
          primaryObjective: {
            description: 'Save bookmarks.',
            problemAddressed: null,
            intendedOutcome: null,
            basis: 'explicit',
            evidence: 'bookmark manager',
          },
          targetUsers: [],
          secondaryUsers: [],
          stakeholders: [],
          primaryWorkflows: [],
          coreConcepts: [],
          projectCharacteristics: [],
          contextualConsiderations: [],
          unknowns: [],
        },
        analysisMode: 'essential',
      }),
    ).rejects.toMatchObject({
      code: 'LLM_TIMEOUT',
      statusCode: 504,
      message: 'The analysis request exceeded its time limit.',
    });
  });
});
