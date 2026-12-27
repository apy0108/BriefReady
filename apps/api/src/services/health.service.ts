import type { APIInfoData, HealthData } from '@briefready/shared-types';

export const API_VERSION = '0.1.0';

export function getHealthStatus(): HealthData {
  return {
    status: 'healthy',
    service: 'briefready-api',
  };
}

export function getApiInfo(): APIInfoData {
  return {
    name: 'BriefReady API',
    version: API_VERSION,
    endpoints: {
      health: '/api/health',
    },
  };
}
