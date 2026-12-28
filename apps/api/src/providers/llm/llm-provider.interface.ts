export type LLMErrorCode =
  | 'LLM_NOT_CONFIGURED'
  | 'LLM_INVALID_CONFIG'
  | 'LLM_AUTH_ERROR'
  | 'LLM_RATE_LIMITED'
  | 'LLM_NETWORK_ERROR'
  | 'LLM_BAD_GATEWAY'
  | 'LLM_UNAVAILABLE'
  | 'LLM_UPSTREAM_TIMEOUT'
  | 'LLM_TIMEOUT'
  | 'LLM_EMPTY_RESPONSE'
  | 'LLM_INCOMPLETE_RESPONSE'
  | 'LLM_BLOCKED_RESPONSE'
  | 'LLM_INVALID_JSON'
  | 'LLM_SCHEMA_VALIDATION_ERROR'
  | 'LLM_PROVIDER_ERROR';

export class LLMProviderError extends Error {
  readonly code: LLMErrorCode;
  readonly statusCode: number;
  readonly retryable: boolean;
  readonly upstreamStatus: number | null;

  constructor(options: {
    code: LLMErrorCode;
    message: string;
    statusCode: number;
    retryable: boolean;
    upstreamStatus?: number | null;
  }) {
    super(options.message);
    this.name = 'LLMProviderError';
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.retryable = options.retryable;
    this.upstreamStatus = options.upstreamStatus ?? null;
  }
}

export interface LLMGenerateRequest {
  requestId?: string;
  systemInstruction: string;
  userContent: string;
  jsonSchema: Record<string, unknown>;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
}

export interface LLMGenerateResult {
  rawText: string;
  provider: string;
  model: string;
}

export interface LLMProvider {
  readonly name: string;
  readonly model: string;
  generateStructuredJson(request: LLMGenerateRequest): Promise<LLMGenerateResult>;
}
