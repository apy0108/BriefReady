import { healthResponseSchema } from '@briefready/schemas';
import { normalizeBaseUrl } from '@briefready/shared-utils';
import type { HealthCheckResult } from '@/types/api';

const DEFAULT_API_BASE_URL = 'http://localhost:8787';

export interface ApiClientOptions {
  baseUrl?: string;
  fetchFn?: typeof fetch;
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  const candidate =
    typeof configured === 'string' && configured.trim().length > 0
      ? configured
      : DEFAULT_API_BASE_URL;
  return normalizeBaseUrl(candidate);
}

export function createApiClient(options: ApiClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? getApiBaseUrl());
  const fetchFn = options.fetchFn ?? fetch;

  async function checkHealth(signal?: AbortSignal): Promise<HealthCheckResult> {
    try {
      const response = await fetchFn(`${baseUrl}/api/health`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal,
      });

      if (!response.ok) {
        return {
          ok: false,
          status: 'disconnected',
          message: `API responded with status ${response.status}`,
        };
      }

      const json: unknown = await response.json();
      const parsed = healthResponseSchema.safeParse(json);

      if (!parsed.success) {
        return {
          ok: false,
          status: 'disconnected',
          message: 'API returned an unexpected health response format',
        };
      }

      return {
        ok: true,
        status: 'connected',
        message: parsed.data.message,
        service: parsed.data.data.service,
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw error;
      }

      return {
        ok: false,
        status: 'disconnected',
        message: error instanceof Error ? error.message : 'Unable to reach BriefReady API',
      };
    }
  }

  return {
    baseUrl,
    checkHealth,
  };
}

export const apiClient = createApiClient();
