import { verifyEvidenceRequestSchema } from '@briefready/schemas';
import type { APIErrorResponse, VerifyEvidenceResponse } from '@briefready/shared-types';
import { Hono } from 'hono';
import type { AppEnv } from '../config/env.js';
import { EvidenceVerificationService } from '../services/evidence-verification/evidence-verification.service.js';

const MAX_BODY_BYTES = 512_000;

export function createEvidenceVerificationRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const service = new EvidenceVerificationService();

  router.post('/v1/analyses/verify-evidence', async (c) => {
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

    const parsed = verifyEvidenceRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: firstIssue
            ? `${firstIssue.path.join('.') || 'request'}: ${firstIssue.message}`
            : 'Invalid evidence verification request.',
          statusCode: 400,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 400);
    }

    const report = service.verify(parsed.data);

    const response: VerifyEvidenceResponse = {
      success: true,
      message: 'Evidence verification completed successfully',
      data: report,
    };

    return c.json(response, 200);
  });

  return router;
}
