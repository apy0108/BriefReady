import { parseAllowedOrigins } from '@briefready/shared-utils';
import {
  DEFAULT_GEMINI_THINKING_LEVEL,
  GEMINI_THINKING_LEVELS,
  type GeminiThinkingLevel,
  parseGeminiThinkingLevel,
} from '../providers/llm/gemini.provider.js';
import {
  DEFAULT_OPENAI_COMPATIBLE_JSON_MODE,
  OPENAI_COMPATIBLE_JSON_MODES,
  type OpenAICompatibleJsonMode,
  parseOpenAICompatibleJsonMode,
} from '../providers/llm/openai-compatible.provider.js';
import { LLMProviderError } from '../providers/llm/llm-provider.interface.js';

export {
  DEFAULT_GEMINI_THINKING_LEVEL,
  DEFAULT_OPENAI_COMPATIBLE_JSON_MODE,
  GEMINI_THINKING_LEVELS,
  type GeminiThinkingLevel,
  OPENAI_COMPATIBLE_JSON_MODES,
  type OpenAICompatibleJsonMode,
};

export type LLMProviderType = 'gemini' | 'openai-compatible';

export interface PipelineWorkflowParams {
  jobId: string;
  startIndex: number;
  requestId: string;
}

export interface AppBindings {
  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
  // Durable production orchestration & persistence (Cloudflare Workflows + D1)
  PIPELINE_WORKFLOW?: Workflow<PipelineWorkflowParams>;
  PIPELINE_DB?: D1Database;
  // Provider selector: "gemini" (default) | "openai-compatible"
  LLM_PROVIDER?: string;
  // Generic OpenAI-compatible provider settings (Groq, OpenRouter, Together AI, etc.)
  LLM_BASE_URL?: string;
  LLM_API_KEY?: string;
  LLM_MODEL?: string;
  LLM_FAST_MODEL?: string;
  LLM_DEEP_MODEL?: string;
  LLM_JSON_MODE?: string;
  LLM_TIMEOUT_MS?: string;
  LLM_MAX_OUTPUT_TOKENS?: string;
  LLM_INCLUDE_TEMPERATURE?: string;
  // Google Gemini settings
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

export function getLLMProviderType(env?: AppBindings): LLMProviderType {
  const raw = env?.LLM_PROVIDER?.trim().toLowerCase();
  if (!raw || raw === 'gemini') {
    return 'gemini';
  }
  if (raw === 'openai-compatible') {
    return 'openai-compatible';
  }
  throw new LLMProviderError({
    code: 'LLM_INVALID_CONFIG',
    message: 'Invalid LLM_PROVIDER configuration. Allowed values are: gemini, openai-compatible.',
    statusCode: 500,
    retryable: false,
  });
}

export interface OpenAICompatibleRuntimeConfig {
  baseUrl: string;
  apiKey: string | undefined;
  model: string;
  jsonMode: OpenAICompatibleJsonMode;
  timeoutMs: number;
  maxOutputTokensCap: number | null;
  includeTemperature: boolean;
}

export function getOpenAICompatibleConfig(
  env: AppBindings | undefined,
  stage: 'fast' | 'deep',
): OpenAICompatibleRuntimeConfig {
  const baseUrl = env?.LLM_BASE_URL?.trim() ?? '';
  if (!baseUrl) {
    throw new LLMProviderError({
      code: 'LLM_INVALID_CONFIG',
      message: 'Missing LLM_BASE_URL configuration for openai-compatible provider.',
      statusCode: 500,
      retryable: false,
    });
  }

  const stageModel =
    stage === 'fast' ? env?.LLM_FAST_MODEL?.trim() : env?.LLM_DEEP_MODEL?.trim();
  const model = stageModel || env?.LLM_MODEL?.trim() || '';
  if (!model) {
    throw new LLMProviderError({
      code: 'LLM_INVALID_CONFIG',
      message: 'Missing LLM_MODEL configuration for openai-compatible provider.',
      statusCode: 500,
      retryable: false,
    });
  }

  const apiKey = env?.LLM_API_KEY?.trim() || undefined;
  const jsonMode = parseOpenAICompatibleJsonMode(env?.LLM_JSON_MODE);
  const timeoutMs = parseTimeoutMs(
    env?.LLM_TIMEOUT_MS,
    stage === 'fast' ? 30_000 : DEFAULT_GEMINI_DEEP_TIMEOUT_MS,
    MAX_GEMINI_DEEP_TIMEOUT_MS,
    'LLM_TIMEOUT_MS',
  );

  let maxOutputTokensCap: number | null = null;
  const rawMaxTokens = env?.LLM_MAX_OUTPUT_TOKENS?.trim();
  if (rawMaxTokens) {
    const parsedMax = Number(rawMaxTokens);
    if (!Number.isFinite(parsedMax) || parsedMax < 256 || parsedMax > 65_536) {
      throw new LLMProviderError({
        code: 'LLM_INVALID_CONFIG',
        message: 'Invalid LLM_MAX_OUTPUT_TOKENS configuration. Must be between 256 and 65536.',
        statusCode: 500,
        retryable: false,
      });
    }
    maxOutputTokensCap = Math.round(parsedMax);
  }

  const rawIncludeTemp = env?.LLM_INCLUDE_TEMPERATURE?.trim().toLowerCase();
  const includeTemperature =
    rawIncludeTemp === 'false' || rawIncludeTemp === '0' ? false : true;

  return {
    baseUrl,
    apiKey,
    model,
    jsonMode,
    timeoutMs,
    maxOutputTokensCap,
    includeTemperature,
  };
}
