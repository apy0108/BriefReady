import {
  type LLMErrorCode,
  type LLMGenerateRequest,
  type LLMGenerateResult,
  type LLMProvider,
  LLMProviderError,
} from './llm-provider.interface.js';

export const GEMINI_THINKING_LEVELS = ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH'] as const;
export type GeminiThinkingLevel = (typeof GEMINI_THINKING_LEVELS)[number];
export const DEFAULT_GEMINI_THINKING_LEVEL: GeminiThinkingLevel = 'LOW';

const GEMINI_THINKING_LEVEL_SET = new Set<string>(GEMINI_THINKING_LEVELS);

export function parseGeminiThinkingLevel(raw: string | undefined): GeminiThinkingLevel {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_GEMINI_THINKING_LEVEL;
  }

  const normalized = raw.trim().toUpperCase();
  if (!GEMINI_THINKING_LEVEL_SET.has(normalized)) {
    throw new LLMProviderError({
      code: 'LLM_INVALID_CONFIG',
      message: 'Invalid GEMINI_THINKING_LEVEL configuration. Allowed values are: MINIMAL, LOW, MEDIUM, HIGH.',
      statusCode: 500,
      retryable: false,
    });
  }

  return normalized as GeminiThinkingLevel;
}

export interface GeminiProviderOptions {
  apiKey?: string;
  model: string;
  /**
   * Pass a thinking level (`MINIMAL` | `LOW` | `MEDIUM` | `HIGH`),
   * `null` to omit `thinkingConfig` completely (e.g. Flash-Lite Stage 1),
   * or leave `undefined` to default to `LOW`.
   */
  thinkingLevel?: GeminiThinkingLevel | null;
  timeoutMs?: number;
  maxRetries?: number;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

interface GeminiGenerateContentResponse {
  promptFeedback?: {
    blockReason?: string;
  };
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
    finishReason?: string;
  }>;
  usageMetadata?: GeminiUsageMetadata;
}

interface DiagnosticLogEntry {
  requestId: string;
  provider: string;
  model: string;
  thinkingLevel: GeminiThinkingLevel | null;
  attempt: number;
  startedAt: string;
  completedAt: string;
  httpStatus: number | null;
  finishReason: string | null;
  truncated: boolean | null;
  candidateCount: number | null;
  hasText: boolean | null;
  errorCategory: string;
  abortedBy?: 'application_timeout' | 'caller_abort' | null;
  durationMs: number;
  retryDelayMs: number | null;
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_RETRIES = 1; // Maximum 2 total attempts (initial + 1 retry)
const MAX_RETRY_DELAY_MS = 3_000;
const MIN_ATTEMPT_BUDGET_MS = 500;

const BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
]);

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(retryAfterHeader: string | null): number | null {
  if (!retryAfterHeader) {
    return null;
  }
  const seconds = Number(retryAfterHeader.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(retryAfterHeader);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

function getRetryDelayMs(retryAfterHeader: string | null, attempt: number): number {
  const retryAfterMs = parseRetryAfterMs(retryAfterHeader);
  if (retryAfterMs !== null) {
    return retryAfterMs;
  }
  const base = 400 * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 150);
  return Math.min(base + jitter, MAX_RETRY_DELAY_MS);
}

function extractUsageFields(usage?: GeminiUsageMetadata): Partial<DiagnosticLogEntry> {
  if (!usage) return {};
  return {
    ...(typeof usage.promptTokenCount === 'number'
      ? { promptTokenCount: usage.promptTokenCount }
      : {}),
    ...(typeof usage.candidatesTokenCount === 'number'
      ? { candidatesTokenCount: usage.candidatesTokenCount }
      : {}),
    ...(typeof usage.thoughtsTokenCount === 'number'
      ? { thoughtsTokenCount: usage.thoughtsTokenCount }
      : {}),
    ...(typeof usage.totalTokenCount === 'number'
      ? { totalTokenCount: usage.totalTokenCount }
      : {}),
  };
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
      message: 'Gemini is temporarily experiencing high demand. Please try again shortly.',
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

/**
 * Isolated Google Gemini REST API provider implementing LLMProvider.
 * - Sends API keys strictly via the x-goog-api-key header (never query strings).
 * - Wraps globalThis.fetch so Cloudflare Workers (workerd) preserves the global receiver.
 * - Enforces a single overall deadline across the initial attempt + bounded retry.
 * - Inspects promptFeedback/finishReason and filters thinking parts before returning JSON text.
 */
export class GeminiProvider implements LLMProvider {
  readonly name = 'gemini';
  readonly model: string;
  readonly thinkingLevel: GeminiThinkingLevel | null;

  private readonly apiKey: string | undefined;
  private readonly defaultTimeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchFn: typeof fetch;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(options: GeminiProviderOptions) {
    this.apiKey = options.apiKey?.trim() || undefined;
    this.model = options.model;
    this.thinkingLevel =
      options.thinkingLevel === null ? null : parseGeminiThinkingLevel(options.thinkingLevel);
    this.defaultTimeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = Math.min(Math.max(0, options.maxRetries ?? DEFAULT_MAX_RETRIES), 1);
    this.fetchFn = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));
    this.sleepFn = options.sleepFn ?? defaultSleep;
  }

  private logDiagnostic(entry: DiagnosticLogEntry, level: 'info' | 'warn' = 'warn'): void {
    if (level === 'info') {
      console.info(JSON.stringify(entry));
      return;
    }
    console.warn(JSON.stringify(entry));
  }

  async generateStructuredJson(request: LLMGenerateRequest): Promise<LLMGenerateResult> {
    const requestId = request.requestId ?? 'unknown';

    if (!this.apiKey) {
      const nowIso = new Date().toISOString();
      this.logDiagnostic({
        requestId,
        provider: this.name,
        model: this.model,
        thinkingLevel: this.thinkingLevel,
        attempt: 0,
        startedAt: nowIso,
        completedAt: nowIso,
        httpStatus: null,
        finishReason: null,
        truncated: null,
        candidateCount: null,
        hasText: null,
        errorCategory: 'LLM_NOT_CONFIGURED',
        durationMs: 0,
        retryDelayMs: null,
      });
      throw new LLMProviderError({
        code: 'LLM_NOT_CONFIGURED',
        message: 'AI analysis service is not configured. Missing GEMINI_API_KEY on the backend.',
        statusCode: 503,
        retryable: false,
      });
    }

    const endpoint = `${GEMINI_API_BASE_URL}/${encodeURIComponent(this.model)}:generateContent`;
    const overallTimeoutMs = request.timeoutMs ?? this.defaultTimeoutMs;
    const deadlineAt = Date.now() + overallTimeoutMs;
    const body = JSON.stringify({
      systemInstruction: {
        parts: [{ text: request.systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: request.userContent }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: request.jsonSchema,
        temperature: request.temperature ?? 0.1,
        maxOutputTokens: request.maxOutputTokens ?? 4096,
        ...(this.thinkingLevel !== null
          ? {
              thinkingConfig: {
                thinkingLevel: this.thinkingLevel,
              },
            }
          : {}),
      },
    });

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      const attemptNumber = attempt + 1;
      const remainingBeforeAttempt = deadlineAt - Date.now();

      if (remainingBeforeAttempt <= 0) {
        const nowIso = new Date().toISOString();
        this.logDiagnostic({
          requestId,
          provider: this.name,
          model: this.model,
          thinkingLevel: this.thinkingLevel,
          attempt: attemptNumber,
          startedAt: nowIso,
          completedAt: nowIso,
          httpStatus: null,
          finishReason: null,
          truncated: null,
          candidateCount: null,
          hasText: null,
          errorCategory: 'LLM_TIMEOUT',
          durationMs: 0,
          retryDelayMs: null,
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
        response = await this.fetchFn(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': this.apiKey,
          },
          body,
          signal: controller.signal,
        });
      } catch (error) {
        clearTimeout(timeoutId);
        const attemptCompletedAt = Date.now();
        const completedAtIso = new Date(attemptCompletedAt).toISOString();
        const durationMs = attemptCompletedAt - attemptStartedAt;

        if (error instanceof Error && error.name === 'AbortError') {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            model: this.model,
            thinkingLevel: this.thinkingLevel,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: null,
            finishReason: null,
            truncated: null,
            candidateCount: null,
            hasText: null,
            errorCategory: 'LLM_TIMEOUT',
            abortedBy: 'application_timeout',
            durationMs,
            retryDelayMs: null,
          });
          throw new LLMProviderError({
            code: 'LLM_TIMEOUT',
            message: 'The analysis request exceeded its time limit.',
            statusCode: 504,
            retryable: true,
          });
        }

        const isIllegalInvocation =
          error instanceof TypeError && /illegal invocation/i.test(error.message);

        const remainingAfterFailure = deadlineAt - Date.now();
        const candidateDelay = getRetryDelayMs(null, attempt);
        const canRetry =
          !isIllegalInvocation &&
          attempt < this.maxRetries &&
          remainingAfterFailure - candidateDelay >= MIN_ATTEMPT_BUDGET_MS;

        this.logDiagnostic({
          requestId,
          provider: this.name,
          model: this.model,
          thinkingLevel: this.thinkingLevel,
          attempt: attemptNumber,
          startedAt: startedAtIso,
          completedAt: completedAtIso,
          httpStatus: null,
          finishReason: null,
          truncated: null,
          candidateCount: null,
          hasText: null,
          errorCategory: isIllegalInvocation ? 'FETCH_ILLEGAL_INVOCATION' : 'LLM_NETWORK_ERROR',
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
          retryable: !isIllegalInvocation,
        });
      }

      clearTimeout(timeoutId);
      const attemptCompletedAt = Date.now();
      const completedAtIso = new Date(attemptCompletedAt).toISOString();
      const durationMs = attemptCompletedAt - attemptStartedAt;

      if (response.ok) {
        let payload: GeminiGenerateContentResponse;
        try {
          payload = (await response.json()) as GeminiGenerateContentResponse;
        } catch {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            model: this.model,
            thinkingLevel: this.thinkingLevel,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason: null,
            truncated: null,
            candidateCount: null,
            hasText: false,
            errorCategory: 'LLM_INVALID_JSON',
            durationMs,
            retryDelayMs: null,
          });
          throw new LLMProviderError({
            code: 'LLM_INVALID_JSON',
            message: 'The AI returned an invalid structured response.',
            statusCode: 502,
            retryable: false,
            upstreamStatus: response.status,
          });
        }

        const usageFields = extractUsageFields(payload.usageMetadata);
        const candidates = payload.candidates ?? [];
        const candidateCount = candidates.length;
        const primaryCandidate = candidates[0];
        const finishReason = primaryCandidate?.finishReason ?? null;
        const truncated = finishReason === 'MAX_TOKENS';

        // 1. Check prompt-level block reason before inspecting candidates.
        if (payload.promptFeedback?.blockReason) {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            model: this.model,
            thinkingLevel: this.thinkingLevel,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason,
            truncated,
            candidateCount,
            hasText: false,
            errorCategory: 'LLM_BLOCKED_RESPONSE',
            durationMs,
            retryDelayMs: null,
            ...usageFields,
          });
          throw new LLMProviderError({
            code: 'LLM_BLOCKED_RESPONSE',
            message: 'The request could not be processed by the AI service.',
            statusCode: 502,
            retryable: false,
            upstreamStatus: response.status,
          });
        }

        // 2. Check missing candidates.
        if (!primaryCandidate) {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            model: this.model,
            thinkingLevel: this.thinkingLevel,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason: null,
            truncated: false,
            candidateCount,
            hasText: false,
            errorCategory: 'LLM_EMPTY_RESPONSE',
            durationMs,
            retryDelayMs: null,
            ...usageFields,
          });
          throw new LLMProviderError({
            code: 'LLM_EMPTY_RESPONSE',
            message: 'The AI provider returned an empty response. Please try again.',
            statusCode: 502,
            retryable: true,
            upstreamStatus: response.status,
          });
        }

        // 3. Extract only non-thinking response text parts.
        const text = primaryCandidate.content?.parts
          ?.filter((part) => part.thought !== true)
          .map((part) => part.text ?? '')
          .join('')
          .trim();
        const hasText = Boolean(text);

        // 4. Reject truncated responses before downstream JSON parsing.
        if (truncated) {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            model: this.model,
            thinkingLevel: this.thinkingLevel,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason,
            truncated: true,
            candidateCount,
            hasText,
            errorCategory: 'LLM_INCOMPLETE_RESPONSE',
            durationMs,
            retryDelayMs: null,
            ...usageFields,
          });
          throw new LLMProviderError({
            code: 'LLM_INCOMPLETE_RESPONSE',
            message: 'The AI response was incomplete. Please try again.',
            statusCode: 502,
            retryable: false,
            upstreamStatus: response.status,
          });
        }

        // 5. Reject blocked finish reasons.
        if (finishReason && BLOCKED_FINISH_REASONS.has(finishReason)) {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            model: this.model,
            thinkingLevel: this.thinkingLevel,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason,
            truncated,
            candidateCount,
            hasText,
            errorCategory: 'LLM_BLOCKED_RESPONSE',
            durationMs,
            retryDelayMs: null,
            ...usageFields,
          });
          throw new LLMProviderError({
            code: 'LLM_BLOCKED_RESPONSE',
            message: 'The request could not be processed by the AI service.',
            statusCode: 502,
            retryable: false,
            upstreamStatus: response.status,
          });
        }

        // 6. Reject empty non-thinking output.
        if (!text) {
          this.logDiagnostic({
            requestId,
            provider: this.name,
            model: this.model,
            thinkingLevel: this.thinkingLevel,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason,
            truncated,
            candidateCount,
            hasText: false,
            errorCategory: 'LLM_EMPTY_RESPONSE',
            durationMs,
            retryDelayMs: null,
            ...usageFields,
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
            model: this.model,
            thinkingLevel: this.thinkingLevel,
            attempt: attemptNumber,
            startedAt: startedAtIso,
            completedAt: completedAtIso,
            httpStatus: response.status,
            finishReason,
            truncated: false,
            candidateCount,
            hasText: true,
            errorCategory: 'NONE',
            durationMs,
            retryDelayMs: null,
            ...usageFields,
          },
          'info',
        );

        return {
          rawText: text,
          provider: this.name,
          model: this.model,
        };
      }

      // Auth / credential errors are NEVER retried and never leak provider bodies.
      if (response.status === 401 || response.status === 403) {
        this.logDiagnostic({
          requestId,
          provider: this.name,
          model: this.model,
          thinkingLevel: this.thinkingLevel,
          attempt: attemptNumber,
          startedAt: startedAtIso,
          completedAt: completedAtIso,
          httpStatus: response.status,
          finishReason: null,
          truncated: null,
          candidateCount: null,
          hasText: null,
          errorCategory: 'LLM_AUTH_ERROR',
          durationMs,
          retryDelayMs: null,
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
          model: this.model,
          thinkingLevel: this.thinkingLevel,
          attempt: attemptNumber,
          startedAt: startedAtIso,
          completedAt: completedAtIso,
          httpStatus: response.status,
          finishReason: null,
          truncated: null,
          candidateCount: null,
          hasText: null,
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
        model: this.model,
        thinkingLevel: this.thinkingLevel,
        attempt: attemptNumber,
        startedAt: startedAtIso,
        completedAt: completedAtIso,
        httpStatus: response.status,
        finishReason: null,
        truncated: null,
        candidateCount: null,
        hasText: null,
        errorCategory: 'LLM_PROVIDER_ERROR',
        durationMs,
        retryDelayMs: null,
      });

      if (response.status === 400) {
        throw new LLMProviderError({
          code: 'LLM_PROVIDER_ERROR',
          message: 'The AI provider rejected the request configuration or credentials.',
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
