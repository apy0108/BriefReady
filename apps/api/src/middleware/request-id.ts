import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../config/env.js';

export const requestIdMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const incomingId = c.req.header('x-request-id')?.trim();
  const requestId = incomingId && incomingId.length <= 128 ? incomingId : crypto.randomUUID();

  c.set('requestId', requestId);
  c.header('X-Request-Id', requestId);

  await next();
});
