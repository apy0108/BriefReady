import type { APIErrorResponse } from '@briefready/shared-types';
import type { ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppEnv } from '../config/env.js';
import { LLMProviderError } from '../providers/llm/llm-provider.interface.js';

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) => {
  const payload: APIErrorResponse = {
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route not found: ${c.req.method} ${c.req.path}`,
      statusCode: 404,
      requestId: c.get('requestId'),
    },
  };

  return c.json(payload, 404);
};

export const errorHandler: ErrorHandler<AppEnv> = (err, c) => {
  const requestId = c.get('requestId');

  if (err instanceof LLMProviderError) {
    const statusCode = err.statusCode as ContentfulStatusCode;
    console.warn(
      JSON.stringify({
        requestId,
        level: 'warn',
        code: err.code,
        status: statusCode,
        path: c.req.path,
      }),
    );

    const payload: APIErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        statusCode,
        requestId,
      },
    };
    return c.json(payload, statusCode);
  }

  if (err instanceof HTTPException) {
    const statusCode = err.status as ContentfulStatusCode;
    const payload: APIErrorResponse = {
      success: false,
      error: {
        code: statusCode === 404 ? 'NOT_FOUND' : 'HTTP_ERROR',
        message: err.message || 'Request failed',
        statusCode,
        requestId,
      },
    };
    return c.json(payload, statusCode);
  }

  console.error(
    JSON.stringify({
      requestId,
      level: 'error',
      message: err instanceof Error ? err.name : 'UnknownError',
      path: c.req.path,
    }),
  );

  const payload: APIErrorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred',
      statusCode: 500,
      requestId,
    },
  };

  return c.json(payload, 500);
};
