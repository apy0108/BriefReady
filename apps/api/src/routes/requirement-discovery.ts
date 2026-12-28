import type { APIErrorResponse, RequirementDiscoveryResponse } from '@briefready/shared-types';
import { Hono } from 'hono';
import { type AppEnv, getDeepGeminiConfig } from '../config/env.js';
import { GeminiProvider } from '../providers/llm/gemini.provider.js';
import type { LLMProvider } from '../providers/llm/llm-provider.interface.js';
import { RequirementDiscoveryService } from '../services/requirement-discovery/requirement-discovery.service.js';
import { requirementDiscoveryRequestSchema } from '../validators/requirement-discovery.schema.js';

const MAX_BODY_BYTES = 256_000;

export function createRequirementDiscoveryRoutes(injectedProvider?: LLMProvider): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post('/requirement-discovery', async (c) => {
    const contentLengthHeader = c.req.header('content-length');
    if (contentLengthHeader) {
      const length = Number(contentLengthHeader);
      if (Number.isFinite(length) && length > MAX_BODY_BYTES) {
        const payload: APIErrorResponse = {
          success: false,
          error: {
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Request body exceeds the maximum allowed size.',
            statusCode: 413,
            requestId: c.get('requestId'),
          },
        };
        return c.json(payload, 413);
      }
    }

    const contentType = c.req.header('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Content-Type must be application/json.',
          statusCode: 415,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 415);
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
          statusCode: 400,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 400);
    }

    const parsed = requirementDiscoveryRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: firstIssue
            ? `${firstIssue.path.join('.') || 'request'}: ${firstIssue.message}`
            : 'Invalid requirement discovery request.',
          statusCode: 400,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 400);
    }

    const provider =
      injectedProvider ??
      (() => {
        const config = getDeepGeminiConfig(c.env);
        return new GeminiProvider({
          apiKey: config.apiKey,
          model: config.model,
          thinkingLevel: config.thinkingLevel,
          timeoutMs: config.timeoutMs,
        });
      })();

    const service = new RequirementDiscoveryService(provider);
    const data = await service.discover(
      parsed.data.originalRequest,
      parsed.data.projectContext,
      parsed.data.analysisMode,
      { requestId: c.get('requestId') },
    );

    const response: RequirementDiscoveryResponse = {
      success: true,
      message: 'Requirements discovered successfully',
      data,
    };

    return c.json(response, 200);
  });

  return router;
}
