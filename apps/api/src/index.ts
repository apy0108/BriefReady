import { Hono } from 'hono';
import type { AppEnv } from './config/env.js';
import { corsMiddleware } from './middleware/cors.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requestLoggerMiddleware } from './middleware/logger.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { healthRoutes } from './routes/health.route.js';

export function createApp(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use('*', requestIdMiddleware);
  app.use('*', requestLoggerMiddleware);
  app.use('*', corsMiddleware);

  app.route('/api', healthRoutes);

  app.notFound(notFoundHandler);
  app.onError(errorHandler);

  return app;
}

const app = createApp();

export default app;
