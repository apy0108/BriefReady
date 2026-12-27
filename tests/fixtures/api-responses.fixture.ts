import type { APIErrorResponse, HealthResponse } from '@briefready/shared-types';

export const validHealthResponseFixture: HealthResponse = {
  success: true,
  message: 'BriefReady API is running',
  data: {
    status: 'healthy',
    service: 'briefready-api',
  },
};

export const validErrorResponseFixture: APIErrorResponse = {
  success: false,
  error: {
    code: 'NOT_FOUND',
    message: 'Route not found',
    statusCode: 404,
    requestId: 'req-test-001',
  },
};
