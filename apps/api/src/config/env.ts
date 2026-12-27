import { parseAllowedOrigins } from '@briefready/shared-utils';

export interface AppBindings {
  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
  /** Reserved for Phase 3+ Google Gemini API integration (unused in Phase 1). */
  GEMINI_API_KEY?: string;
}

export interface AppVariables {
  requestId: string;
}

export interface AppEnv {
  Bindings: AppBindings;
  Variables: AppVariables;
}

const DEFAULT_ALLOWED_ORIGINS = ['http://localhost:5173'];

export function getAllowedOrigins(env?: AppBindings): string[] {
  const configured = parseAllowedOrigins(env?.ALLOWED_ORIGINS);
  return configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
}
