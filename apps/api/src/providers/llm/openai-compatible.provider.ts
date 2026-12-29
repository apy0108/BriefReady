import {
  type LLMErrorCode,
  type LLMGenerateRequest,
  type LLMGenerateResult,
  type LLMProvider,
  LLMProviderError,
} from './llm-provider.interface.js';

export const OPENAI_COMPATIBLE_JSON_MODES = [
  'json_object',
  'json_schema',
  'prompt_only',
] as const;
export type OpenAICompatibleJsonMode = (typeof OPENAI_COMPATIBLE_JSON_MODES)[number];
export const DEFAULT_OPENAI_COMPATIBLE_JSON_MODE: OpenAICompatibleJsonMode = 'json_object';

const JSON_MODE_SET = new Set<string>(OPENAI_COMPATIBLE_JSON_MODES);

export function parseOpenAICompatibleJsonMode(
  raw: string | undefined,
): OpenAICompatibleJsonMode {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_OPENAI_COMPATIBLE_JSON_MODE;
  }
  const normalized = raw.trim().toLowerCase();
  if (!JSON_MODE_SET.has(normalized)) {
    throw new LLMProviderError({
      code: 'LLM_INVALID_CONFIG',
      message:
        'Invalid LLM_JSON_MODE configuration. Allowed values are: json_object, json_schema, prompt_only.',
      statusCode: 500,
      retryable: false,
    });
  }
  return normalized as OpenAICompatibleJsonMode;
}

export function buildChatCompletionsUrl(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  if (!cleaned) {
    throw new LLMProviderError({
      code: 'LLM_INVALID_CONFIG',
      message: 'Missing LLM_BASE_URL configuration for openai-compatible provider.',
      statusCode: 500,
      retryable: false,
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new LLMProviderError({
      code: 'LLM_INVALID_CONFIG',
      message: 'Invalid LLM_BASE_URL configuration. Must be a valid http(s) URL.',
      statusCode: 500,
      retryable: false,
    });
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new LLMProviderError({
      code: 'LLM_INVALID_CONFIG',
      message: 'Invalid LLM_BASE_URL protocol. Only http and https are supported.',
      statusCode: 500,
      retryable: false,
    });
  }

  if (cleaned.endsWith('/chat/completions')) {
    return cleaned;
  }
  return `${cleaned}/chat/completions`;
}

function getSafeBaseHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'invalid-host';
  }
}

export interface OpenAICompatibleProviderOptions {
  baseUrl: string;
  apiKey?: string;
  model: string;
  jsonMode?: OpenAICompatibleJsonMode;
  timeoutMs?: number;
  maxOutputTokensCap?: number | null;
  includeTemperature?: boolean;
  maxRetries?: number;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }> | null;
    };
    finish_reason?: string | null;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

const DEFAULT_TIMEOUT_MS = 90_000;
const DEFAULT_MAX_RETRIES = 1;
const MAX_RETRY_DELAY_MS = 3_000;
const MIN_ATTEMPT_BUDGET_MS = 500;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(header);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

function getRetryDelayMs(retryAfterHeader: string | null, attempt: number): number {
  const retryAfterMs = parseRetryAfterMs(retryAfterHeader);
  if (retryAfterMs !== null) return retryAfterMs;
  const base = 400 * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 150);
  return Math.min(base + jitter, MAX_RETRY_DELAY_MS);
}

function mapUpstreamStatus(status: number): {
  code: LLMErrorCode;
  statusCode: number;
  message: string;
  retryable: boolean;
} {
  if (status === 429) {
    return {
      code: 'LLM_RATE_LIMITED',
      statusCode: 429,
      message: 'API request limit reached. Please try again later.',
      retryable: true,
    };
  }
  if (status === 503) {
    return {
      code: 'LLM_UNAVAILABLE',
      statusCode: 503,
      message: 'The AI provider is temporarily experiencing high demand. Please try again shortly.',
      retryable: true,
    };
  }
  if (status === 502) {
    return {
      code: 'LLM_BAD_GATEWAY',
      statusCode: 502,
      message: 'Upstream AI gateway error. Please try again shortly.',
      retryable: true,
    };
  }
  return {
    code: 'LLM_UPSTREAM_TIMEOUT',
    statusCode: 504,
    message: 'The analysis request exceeded its time limit.',
    retryable: true,
  };
}

function extractMessageText(
  content: string | Array<{ type?: string; text?: string }> | null | undefined,
): string {
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }
  return '';
}

/**
 * Generic capability-aware OpenAI-compatible Chat Completions adapter.
 * Compatible with Groq, OpenRouter, Together AI, and other OpenAI-compatible providers.
 * - Uses globalThis.fetch wrapper for Cloudflare Workers (workerd) safety.
 * - Sends Authorization strictly via Bearer header (never logged or placed in query strings).
 * - Never falls back to another provider automatically.
 */
export class OpenAICompatibleProvider implements LLMProvider {
  readonly name = 'openai-compatible';
  readonly model: string;
  readonly endpoint: string;
  readonly jsonMode: OpenAICompatibleJsonMode;

  private readonly apiKey: string | undefined;
  private readonly defaultTimeoutMs: number;
  private readonly maxOutputTokensCap: number | null;
  private readonly includeTemperature: boolean;
  private readonly maxRetries: number;
  private readonly fetchFn: typeof fetch;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly baseHost: string;

  constructor(options: OpenAICompatibleProviderOptions) {
    this.endpoint = buildChatCompletionsUrl(options.baseUrl);
    this.baseHost = getSafeBaseHost(this.endpoint);
    this.apiKey = options.apiKey?.trim() || undefined;
    this.model = options.model.trim();
    if (!this.model) {
      throw new LLMProviderError({
        code: 'LLM_INVALID_CONFIG',
        message: 'Missing LLM_MODEL configuration for openai-compatible provider.',
        statusCode: 500,
        retryable: false,
      });
    }
    this.jsonMode = options.jsonMode ?? DEFAULT_OPENAI_COMPATIBLE_JSON_MODE;
    this.defaultTimeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxOutputTokensCap = options.maxOutputTokensCap ?? null;
    this.includeTemperature = options.includeTemperature ?? true;
    this.maxRetries = Math.min(Math.max(0, options.maxRetries ?? DEFAULT_MAX_RETRIES), 1);
    this.fetchFn = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));
    this.sleepFn = options.sleepFn ?? defaultSleep;
  }

  private logDiagnostic(entry: Record<string, unknown>, level: 'info' | 'warn' = 'warn'): void {
    if (level === 'info') {
      console.info(JSON.stringify(entry));
      return;
    }
    console.warn(JSON.stringify(entry));
  }

  async generateStructuredJson(request: LLMGenerateRequest): Promise<LLMGenerateResult> {
    const requestId = request.requestId ?? 'unknown';

    if (!this.apiKey) {
      this.logDiagnostic({
        requestId,
        provider: this.name,
        baseHost: this.baseHost,
        model: this.model,
        jsonMode: this.jsonMode,
        errorCategory: 'LLM_NOT_CONFIGURED',
        durationMs: 0,
      });
      throw new LLMProviderError({
        code: 'LLM_NOT_CONFIGURED',
        message: 'AI analysis service is not configured. Missing LLM_API_KEY on the backend.',
        statusCode: 503,
        retryable: false,
      });
    }

    const overallTimeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;
    const deadlineAt = Date.now() + overallTimeoutMs;

    const requestedMaxTokens = request.maxOutputTokens ?? 4096;
    const maxTokens =
      this.maxOutputTokensCap !== null
        ? Math.min(requestedMaxTokens, this.maxOutputTokensCap)
        : requestedMaxTokens;

    const systemContent =
      this.jsonMode === 'json_schema'
        ? request.systemInstruction
        : [
            request.systemInstruction,
            '',
            'Respond ONLY with a single valid JSON object matching this JSON Schema (no markdown fences, no commentary):',
            JSON.stringify(request.jsonSchema),
          ].join('\n');

    const payloadBody: Record<string, unknown> = {
      model: this.model,
      messages: [
        { role: 'system', content: systemContent },
        { role: 'user', content: request.userContent },
      ],
      max_tokens: maxTokens,
    };

    if (this.includeTemperature && typeof request.temperature === 'number') {
      payloadBody.temperature = request.temperature;
    }

    if (this.jsonMode === 'json_schema') {
      payloadBody.response_format = {
        type: 'json_schema',
        json_schema: {
          name: 'briefready_structured_output',
          strict: false,
          schema: request.jsonSchema,
        },
      };
    } else if (this.jsonMode === 'json_object') {
      payloadBody.response_format = { type: 'json_object' };
    }

    const body = JSON.stringify(payloadBody);

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      const attemptNumber = attempt + 1;
      const remainingBeforeAttempt = deadlineAt - Date.now();
      if (remainingBeforeAttempt <= 0) {
        this.logDiagnostic({
          requestId,
          provider: this.name,
          baseHost: this.baseHost,
          model: this.model,
          jsonMode: this.jsonMode,
          attempt: attemptNumber,
          errorCategory: 'LLM_TIMEOUT',
          durationMs: 0,
        });
        throw new LLMProviderError({
          code: 'LLM_TIMEOUT',
          message: 'The analysis request exceeded its time limit.',
          statusCode: 504,
          retryable: true,
        });
      }

      const attemptStartedAt = Date.now();
      const startedAtIso = new Date(attemptStartedAt).toISOString();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), remainingBeforeAttempt);

      let response: Response;
      try {
        response = await this.fetchFn(this.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
          body,
          signal: controller.signal,
        });
      } catch (error) {
        clearTimeout(timeoutId);
        const durationMs = Date.now() - attemptStartedAt;

        if (error instanceof Error && error.name === 'AbortError') {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            baseHost: this.baseHost,
            model: this.model,
            jsonMode: this.jsonMode,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: new Date().toISOString(),
            httpStatus: null,
            errorCategory: 'LLM_TIMEOUT',
            durationMs,
          });
          throw new LLMProviderError({
            code: 'LLM_TIMEOUT',
            message: 'The analysis request exceeded its time limit.',
            statusCode: 504,
            retryable: true,
          });
        }

        const remainingAfterFailure = deadlineAt - Date.now();
        const candidateDelay = getRetryDelayMs(null, attempt);
        const canRetry =
          attempt < this.maxRetries &&
          remainingAfterFailure - candidateDelay >= MIN_ATTEMPT_BUDGET_MS;

        this.logDiagnostic({
          requestId,
          provider: this.name,
          baseHost: this.baseHost,
          model: this.model,
          jsonMode: this.jsonMode,
          attempt: attemptNumber,
          startedAt: startedAtIso,
          completedAt: new Date().toISOString(),
          httpStatus: null,
          errorCategory: 'LLM_NETWORK_ERROR',
          durationMs,
          retryDelayMs: canRetry ? candidateDelay : null,
        });

        if (canRetry) {
          await this.sleepFn(candidateDelay);
          continue;
        }

        throw new LLMProviderError({
          code: 'LLM_NETWORK_ERROR',
          message:
            'Unable to reach the AI analysis service due to a network or runtime error. Please try again.',
          statusCode: 503,
          retryable: true,
        });
      }

      clearTimeout(timeoutId);
      const durationMs = Date.now() - attemptStartedAt;
      const completedAtIso = new Date().toISOString();

      if (response.ok) {
        let payload: ChatCompletionResponse;
        try {
          payload = (await response.json()) as ChatCompletionResponse;
        } catch {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            baseHost: this.baseHost,
            model: this.model,
            jsonMode: this.jsonMode,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            errorCategory: 'LLM_INVALID_JSON',
            durationMs,
          });
          throw new LLMProviderError({
            code: 'LLM_INVALID_JSON',
            message: 'The AI returned an invalid structured response.',
            statusCode: 502,
            retryable: false,
            upstreamStatus: response.status,
          });
        }

        const primaryChoice = payload.choices?.[0];
        const finishReason = primaryChoice?.finish_reason ?? null;
        const truncated = finishReason === 'length';
        const text = extractMessageText(primaryChoice?.message?.content);
        const usage = payload.usage
          ? {
              ...(typeof payload.usage.prompt_tokens === 'number'
                ? { promptTokenCount: payload.usage.prompt_tokens }
                : {}),
              ...(typeof payload.usage.completion_tokens === 'number'
                ? { candidatesTokenCount: payload.usage.completion_tokens }
                : {}),
              ...(typeof payload.usage.total_tokens === 'number'
                ? { totalTokenCount: payload.usage.total_tokens }
                : {}),
            }
          : {};

        if (truncated) {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            baseHost: this.baseHost,
            model: this.model,
            jsonMode: this.jsonMode,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason,
            truncated: true,
            hasText: Boolean(text),
            errorCategory: 'LLM_INCOMPLETE_RESPONSE',
            durationMs,
            ...usage,
          });
          throw new LLMProviderError({
            code: 'LLM_INCOMPLETE_RESPONSE',
            message: 'The AI response was incomplete. Please try again.',
            statusCode: 502,
            retryable: false,
            upstreamStatus: response.status,
          });
        }

        if (finishReason === 'content_filter') {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            baseHost: this.baseHost,
            model: this.model,
            jsonMode: this.jsonMode,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason,
            truncated: false,
            hasText: Boolean(text),
            errorCategory: 'LLM_BLOCKED_RESPONSE',
            durationMs,
            ...usage,
          });
          throw new LLMProviderError({
            code: 'LLM_BLOCKED_RESPONSE',
            message: 'The request could not be processed by the AI service.',
            statusCode: 502,
            retryable: false,
            upstreamStatus: response.status,
          });
        }

        if (!text) {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            baseHost: this.baseHost,
            model: this.model,
            jsonMode: this.jsonMode,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason,
            truncated: false,
            hasText: false,
            errorCategory: 'LLM_EMPTY_RESPONSE',
            durationMs,
            ...usage,
          });
          throw new LLMProviderError({
            code: 'LLM_EMPTY_RESPONSE',
            message: 'The AI provider returned an empty response. Please try again.',
            statusCode: 502,
            retryable: true,
            upstreamStatus: response.status,
          });
        }

        this.logDiagnostic(
          {
            requestId,
            provider: this.name,
            baseHost: this.baseHost,
            model: this.model,
            jsonMode: this.jsonMode,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason,
            truncated: false,
            hasText: true,
            errorCategory: 'NONE',
            durationMs,
            ...usage,
          },
          'info',
        );

        return {
          rawText: text,
          provider: this.name,
          model: this.model,
        };
      }

      if (response.status === 401 || response.status === 403) {
        this.logDiagnostic({
          requestId,
          provider: this.name,
          baseHost: this.baseHost,
          model: this.model,
          jsonMode: this.jsonMode,
          attempt: attemptNumber,
          httpStatus: response.status,
          errorCategory: 'LLM_AUTH_ERROR',
          durationMs,
        });
        throw new LLMProviderError({
          code: 'LLM_AUTH_ERROR',
          message:
            'AI service authentication or permission error. Please check the backend configuration.',
          statusCode: 502,
          retryable: false,
          upstreamStatus: response.status,
        });
      }

      if (
        response.status === 429 ||
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504
      ) {
        const mapped = mapUpstreamStatus(response.status);
        const remainingAfterResponse = deadlineAt - Date.now();
        const candidateDelay = getRetryDelayMs(response.headers.get('retry-after'), attempt);
        const canRetry =
          attempt < this.maxRetries &&
          candidateDelay <= MAX_RETRY_DELAY_MS &&
          remainingAfterResponse - candidateDelay >= MIN_ATTEMPT_BUDGET_MS;

        this.logDiagnostic({
          requestId,
          provider: this.name,
          baseHost: this.baseHost,
          model: this.model,
          jsonMode: this.jsonMode,
          attempt: attemptNumber,
          httpStatus: response.status,
          errorCategory: mapped.code,
          durationMs,
          retryDelayMs: canRetry ? candidateDelay : null,
        });

        if (canRetry) {
          await this.sleepFn(candidateDelay);
          continue;
        }

        throw new LLMProviderError({
          code: mapped.code,
          message: mapped.message,
          statusCode: mapped.statusCode,
          retryable: mapped.retryable,
          upstreamStatus: response.status,
        });
      }

      this.logDiagnostic({
        requestId,
        provider: this.name,
        baseHost: this.baseHost,
        model: this.model,
        jsonMode: this.jsonMode,
        attempt: attemptNumber,
        httpStatus: response.status,
        errorCategory: 'LLM_PROVIDER_ERROR',
        durationMs,
      });

      throw new LLMProviderError({
        code: 'LLM_PROVIDER_ERROR',
        message:
          response.status === 400
            ? 'The AI provider rejected the request configuration, model, or parameters.'
            : 'Unexpected error communicating with the AI provider.',
        statusCode: 502,
        retryable: false,
        upstreamStatus: response.status,
      });
    }

    throw new LLMProviderError({
      code: 'LLM_PROVIDER_ERROR',
      message: 'Unexpected error communicating with the AI provider.',
      statusCode: 502,
      retryable: false,
    });
  }
}
