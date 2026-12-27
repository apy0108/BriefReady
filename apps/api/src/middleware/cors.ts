import { cors } from 'hono/cors';
import { createMiddleware } from 'hono/factory';
import { getAllowedOrigins, type AppEnv } from '../config/env.js';

export const corsMiddleware = createMiddleware<AppEnv>((c, next) => {
  const allowedOrigins = getAllowedOrigins(c.env);

  const handler = cors({
    origin: (origin) => {
      if (!origin) {
        return allowedOrigins[0] ?? '';
      }
      return allowedOrigins.includes(origin) ? origin : '';
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Accept', 'X-Request-Id'],
    exposeHeaders: ['X-Request-Id'],
    maxAge: 600,
  });

  return handler(c, next);
});
