import { apiErrorResponseSchema, healthResponseSchema } from '@briefready/schemas';
import { normalizeBaseUrl, parseAllowedOrigins } from '@briefready/shared-utils';
import { describe, expect, it } from 'vitest';
import {
  validErrorResponseFixture,
  validHealthResponseFixture,
} from '../fixtures/api-responses.fixture.js';

describe('Shared Zod schemas', () => {
  it('validates a correct health response', () => {
    const result = healthResponseSchema.safeParse(validHealthResponseFixture);
    expect(result.success).toBe(true);
  });

  it('rejects invalid health responses', () => {
    expect(
      healthResponseSchema.safeParse({
        success: true,
        message: 'Running',
        data: { status: 'down', service: 'briefready-api' },
      }).success,
    ).toBe(false);

    expect(
      healthResponseSchema.safeParse({
        success: false,
        message: 'Running',
        data: { status: 'healthy', service: 'briefready-api' },
      }).success,
    ).toBe(false);

    expect(healthResponseSchema.safeParse({}).success).toBe(false);
  });

  it('validates a correct API error response', () => {
    const result = apiErrorResponseSchema.safeParse(validErrorResponseFixture);
    expect(result.success).toBe(true);
  });

  it('rejects invalid API error responses', () => {
    expect(
      apiErrorResponseSchema.safeParse({
        success: false,
        error: { code: 'OK', message: 'Not an error', statusCode: 200 },
      }).success,
    ).toBe(false);

    expect(
      apiErrorResponseSchema.safeParse({
        success: true,
        error: { code: 'NOT_FOUND', message: 'Missing', statusCode: 404 },
      }).success,
    ).toBe(false);
  });
});

describe('Shared URL utilities', () => {
  it('normalizes trailing slashes and parses unique CORS origins', () => {
    expect(normalizeBaseUrl('http://localhost:8787///')).toBe('http://localhost:8787');
    expect(
      parseAllowedOrigins('http://localhost:5173/, http://localhost:4173, http://localhost:5173'),
    ).toEqual(['http://localhost:5173', 'http://localhost:4173']);
    expect(parseAllowedOrigins(undefined)).toEqual([]);
  });
});
