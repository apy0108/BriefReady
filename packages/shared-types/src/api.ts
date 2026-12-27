export interface APIResponse<T> {
  success: true;
  message: string;
  data: T;
}

export interface APIError {
  code: string;
  message: string;
  statusCode: number;
  requestId?: string;
}

export interface APIErrorResponse {
  success: false;
  error: APIError;
}

export interface HealthData {
  status: 'healthy';
  service: 'briefready-api';
}

export type HealthResponse = APIResponse<HealthData>;

export interface APIInfoData {
  name: 'BriefReady API';
  version: string;
  endpoints: {
    health: '/api/health';
  };
}

export type APIInfoResponse = APIResponse<APIInfoData>;
