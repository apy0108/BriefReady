import { parseAllowedOrigins } from '@briefready/shared-utils';

export interface AppBindings {
  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_TIMEOUT_MS?: string;
}

export interface AppVariables {
  requestId: string;
}

export interface AppEnv {
  Bindings: AppBindings;
  Variables: AppVariables;
}

const DEFAULT_ALLOWED_ORIGINS = ['http://localhost:5173'];

/**
 * Verified active Google Gemini Flash model (see docs/PHASE_3_IMPLEMENTATION.md).
 * Override via GEMINI_MODEL without changing application code.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
export const DEFAULT_GEMINI_TIMEOUT_MS = 20_000;

export function getAllowedOrigins(env?: AppBindings): string[] {
  const configured = parseAllowedOrigins(env?.ALLOWED_ORIGINS);
  return configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
}

export interface GeminiRuntimeConfig {
  apiKey: string | undefined;
  model: string;
  timeoutMs: number;
}

export function getGeminiConfig(env?: AppBindings): GeminiRuntimeConfig {
  const rawTimeout = env?.GEMINI_TIMEOUT_MS ? Number(env.GEMINI_TIMEOUT_MS) : NaN;
  const timeoutMs =
    Number.isFinite(rawTimeout) && rawTimeout >= 1000 && rawTimeout <= 60_000
      ? rawTimeout
      : DEFAULT_GEMINI_TIMEOUT_MS;

  const model = env?.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const apiKey = env?.GEMINI_API_KEY?.trim() || undefined;

  return {
    apiKey,
    model,
    timeoutMs,
  };
}
