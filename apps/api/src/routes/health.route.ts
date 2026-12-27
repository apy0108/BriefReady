import type { APIInfoResponse, HealthResponse } from '@briefready/shared-types';
import { Hono } from 'hono';
import type { AppEnv } from '../config/env.js';
import { getApiInfo, getHealthStatus } from '../services/health.service.js';

export const healthRoutes = new Hono<AppEnv>();

healthRoutes.get('/', (c) => {
  const payload: APIInfoResponse = {
    success: true,
    message: 'BriefReady API information',
    data: getApiInfo(),
  };

  return c.json(payload, 200);
});

healthRoutes.get('/health', (c) => {
  const payload: HealthResponse = {
    success: true,
    message: 'BriefReady API is running',
    data: getHealthStatus(),
  };

  return c.json(payload, 200);
});
