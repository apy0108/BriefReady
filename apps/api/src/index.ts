import { Hono } from 'hono';
import type { AppEnv } from './config/env.js';
import { corsMiddleware } from './middleware/cors.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requestLoggerMiddleware } from './middleware/logger.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import type { LLMProvider } from './providers/llm/llm-provider.interface.js';
import { createEvidenceVerificationRoutes } from './routes/evidence-verification.js';
import { healthRoutes } from './routes/health.route.js';
import { createProjectBriefRoutes } from './routes/project-brief.js';
import { createProjectUnderstandingRoutes } from './routes/project-understanding.js';
import { createRequirementDiscoveryRoutes } from './routes/requirement-discovery.js';
import { createRequirementPrioritisationRoutes } from './routes/requirement-prioritisation.js';
import { createRequirementRefinementRoutes } from './routes/requirement-refinement.js';

export interface CreateAppOptions {
  llmProvider?: LLMProvider;
}

export function createApp(options: CreateAppOptions = {}): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use('*', requestIdMiddleware);
  app.use('*', requestLoggerMiddleware);
  app.use('*', corsMiddleware);

  app.route('/api', healthRoutes);
  app.route('/api', createProjectUnderstandingRoutes(options.llmProvider));
  app.route('/api', createRequirementDiscoveryRoutes(options.llmProvider));
  app.route('/api', createEvidenceVerificationRoutes());
  app.route('/api', createRequirementRefinementRoutes(options.llmProvider));
  app.route('/api', createRequirementPrioritisationRoutes(options.llmProvider));
  app.route('/api', createProjectBriefRoutes(options.llmProvider));

  app.notFound(notFoundHandler);
  app.onError(errorHandler);

  return app;
}

const app = createApp();

export default app;
