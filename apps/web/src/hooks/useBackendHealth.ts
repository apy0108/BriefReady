import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/services/api-client';
import type { HealthCheckResult } from '@/types/api';

const CHECKING_STATE: HealthCheckResult = {
  ok: false,
  status: 'checking',
  message: 'Checking backend connectivity…',
};

const DISCONNECTED_FALLBACK: HealthCheckResult = {
  ok: false,
  status: 'disconnected',
  message: 'Unable to reach BriefReady API',
};

export function useBackendHealth() {
  const [health, setHealth] = useState<HealthCheckResult>(CHECKING_STATE);

  useEffect(() => {
    const controller = new AbortController();

    void apiClient
      .checkHealth(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setHealth(result);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        if (!controller.signal.aborted) {
          setHealth(DISCONNECTED_FALLBACK);
        }
      });

    return () => controller.abort();
  }, []);

  const recheck = useCallback(() => {
    setHealth(CHECKING_STATE);
    void apiClient
      .checkHealth()
      .then((result) => {
        setHealth(result);
      })
      .catch(() => {
        setHealth(DISCONNECTED_FALLBACK);
      });
  }, []);

  return {
    health,
    recheck,
  };
}
