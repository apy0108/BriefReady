import { parseAllowedOrigins } from '@briefready/shared-utils';
import {
  DEFAULT_GEMINI_THINKING_LEVEL,
  GEMINI_THINKING_LEVELS,
  type GeminiThinkingLevel,
  parseGeminiThinkingLevel,
} from '../providers/llm/gemini.provider.js';
import { LLMProviderError } from '../providers/llm/llm-provider.interface.js';

export { DEFAULT_GEMINI_THINKING_LEVEL, GEMINI_THINKING_LEVELS, type GeminiThinkingLevel };

export interface AppBindings {
  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
  GEMINI_API_KEY?: string;
  // Legacy single-model settings (preserved for compatibility)
  GEMINI_MODEL?: string;
  GEMINI_THINKING_LEVEL?: string;
  GEMINI_TIMEOUT_MS?: string;
  // Stage 1: Fast Project Understanding
  GEMINI_FAST_MODEL?: string;
  GEMINI_FAST_THINKING_LEVEL?: string;
  GEMINI_FAST_TIMEOUT_MS?: string;
  // Stage 2: Deep Requirement Analysis
  GEMINI_DEEP_MODEL?: string;
  GEMINI_DEEP_THINKING_LEVEL?: string;
  GEMINI_DEEP_TIMEOUT_MS?: string;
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
 * Legacy default model retained for backward compatibility with getGeminiConfig().
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
export const DEFAULT_GEMINI_TIMEOUT_MS = 20_000;

/**
 * Two-stage defaults:
 * - Stage 1 uses gemini-3.5-flash-lite with thinkingConfig omitted.
 * - Stage 2 uses gemini-helium with LOW thinking level and an explicit 120s deadline.
 */
export const DEFAULT_GEMINI_FAST_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_GEMINI_FAST_TIMEOUT_MS = 20_000;
export const DEFAULT_GEMINI_DEEP_MODEL = 'gemini-helium';
export const DEFAULT_GEMINI_DEEP_THINKING_LEVEL: GeminiThinkingLevel = 'LOW';
export const DEFAULT_GEMINI_DEEP_TIMEOUT_MS = 120_000;

const MIN_GEMINI_TIMEOUT_MS = 1_000;
const MAX_GEMINI_FAST_TIMEOUT_MS = 60_000;
const MAX_GEMINI_DEEP_TIMEOUT_MS = 180_000;

function parseTimeoutMs(
  raw: string | undefined,
  defaultMs: number,
  maxMs: number,
  envName: string,
): number {
  if (raw === undefined || raw.trim() === '') {
    return defaultMs;
  }
  const value = Number(raw.trim());
  if (!Number.isFinite(value) || value < MIN_GEMINI_TIMEOUT_MS || value > maxMs) {
    throw new LLMProviderError({
      code: 'LLM_INVALID_CONFIG',
      message: `Invalid ${envName} configuration. Must be a number between ${MIN_GEMINI_TIMEOUT_MS} and ${maxMs}.`,
      statusCode: 500,
      retryable: false,
    });
  }
  return Math.round(value);
}

export function getAllowedOrigins(env?: AppBindings): string[] {
  const configured = parseAllowedOrigins(env?.ALLOWED_ORIGINS);
  return configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
}

export interface GeminiRuntimeConfig {
  apiKey: string | undefined;
  model: string;
  thinkingLevel: GeminiThinkingLevel | null;
  timeoutMs: number;
}

export function getGeminiConfig(env?: AppBindings): GeminiRuntimeConfig {
  const rawTimeout = env?.GEMINI_TIMEOUT_MS ? Number(env.GEMINI_TIMEOUT_MS) : NaN;
  const timeoutMs =
    Number.isFinite(rawTimeout) && rawTimeout >= MIN_GEMINI_TIMEOUT_MS && rawTimeout <= 60_000
      ? rawTimeout
      : DEFAULT_GEMINI_TIMEOUT_MS;

  const model = env?.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const thinkingLevel = parseGeminiThinkingLevel(env?.GEMINI_THINKING_LEVEL);
  const apiKey = env?.GEMINI_API_KEY?.trim() || undefined;

  return {
    apiKey,
    model,
    thinkingLevel,
    timeoutMs,
  };
}

/**
 * Stage 1 configuration (fast project understanding).
 * Omits thinkingConfig by default so Flash-Lite receives no unnecessary thinking parameter.
 */
export function getFastGeminiConfig(env?: AppBindings): GeminiRuntimeConfig {
  const apiKey = env?.GEMINI_API_KEY?.trim() || undefined;
  const model = env?.GEMINI_FAST_MODEL?.trim() || DEFAULT_GEMINI_FAST_MODEL;
  const rawThinking = env?.GEMINI_FAST_THINKING_LEVEL?.trim();
  const thinkingLevel = rawThinking ? parseGeminiThinkingLevel(rawThinking) : null;
  const timeoutMs = parseTimeoutMs(
    env?.GEMINI_FAST_TIMEOUT_MS,
    DEFAULT_GEMINI_FAST_TIMEOUT_MS,
    MAX_GEMINI_FAST_TIMEOUT_MS,
    'GEMINI_FAST_TIMEOUT_MS',
  );

  return {
    apiKey,
    model,
    thinkingLevel,
    timeoutMs,
  };
}

/**
 * Stage 2 configuration (deep requirement discovery).
 * Uses gemini-helium with LOW thinking level and an explicit deadline (up to 180s).
 */
export function getDeepGeminiConfig(env?: AppBindings): GeminiRuntimeConfig {
  const apiKey = env?.GEMINI_API_KEY?.trim() || undefined;
  const model =
    env?.GEMINI_DEEP_MODEL?.trim() || env?.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_DEEP_MODEL;

  const rawDeepThinking = env?.GEMINI_DEEP_THINKING_LEVEL?.trim();
  const rawLegacyThinking = env?.GEMINI_THINKING_LEVEL?.trim();
  const thinkingLevel = rawDeepThinking
    ? parseGeminiThinkingLevel(rawDeepThinking)
    : rawLegacyThinking
      ? parseGeminiThinkingLevel(rawLegacyThinking)
      : DEFAULT_GEMINI_DEEP_THINKING_LEVEL;

  const timeoutMs = parseTimeoutMs(
    env?.GEMINI_DEEP_TIMEOUT_MS,
    DEFAULT_GEMINI_DEEP_TIMEOUT_MS,
    MAX_GEMINI_DEEP_TIMEOUT_MS,
    'GEMINI_DEEP_TIMEOUT_MS',
  );

  return {
    apiKey,
    model,
    thinkingLevel,
    timeoutMs,
  };
}
