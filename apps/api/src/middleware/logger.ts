import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../config/env.js';

/**
 * Logs minimal request metadata without headers, request bodies, or secrets.
 */
export const requestLoggerMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const startedAt = Date.now();
  await next();

  const durationMs = Date.now() - startedAt;
  const logEntry = {
    requestId: c.get('requestId'),
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    durationMs,
  };

  console.info(JSON.stringify(logEntry));
});
