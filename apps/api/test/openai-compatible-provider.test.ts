import { projectUnderstandingResponseSchema } from '@briefready/schemas';
import { describe, expect, it, vi } from 'vitest';
import { getLLMProviderType, getOpenAICompatibleConfig } from '../src/config/env.js';
import { createApp } from '../src/index.js';
import { GeminiProvider } from '../src/providers/llm/gemini.provider.js';
import { createLLMProvider } from '../src/providers/llm/llm-provider.factory.js';
import { LLMProviderError } from '../src/providers/llm/llm-provider.interface.js';
import {
  buildChatCompletionsUrl,
  OpenAICompatibleProvider,
} from '../src/providers/llm/openai-compatible.provider.js';

function makeOkCompletion(content: string, finishReason = 'stop') {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content }, finish_reason: finishReason }],
      usage: { prompt_tokens: 120, completion_tokens: 45, total_tokens: 165 },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('buildChatCompletionsUrl', () => {
  it('normalizes Groq, OpenRouter, Together AI, trailing slashes, and full endpoints', () => {
    expect(buildChatCompletionsUrl('https://api.groq.com/openai/v1')).toBe(
      'https://api.groq.com/openai/v1/chat/completions',
    );
    expect(buildChatCompletionsUrl('https://openrouter.ai/api/v1///')).toBe(
      'https://openrouter.ai/api/v1/chat/completions',
    );
    expect(buildChatCompletionsUrl('https://api.together.xyz/v1/chat/completions')).toBe(
      'https://api.together.xyz/v1/chat/completions',
    );
  });

  it('rejects empty, malformed, and non-http(s) base URLs', () => {
    expect(() => buildChatCompletionsUrl('')).toThrow(LLMProviderError);
    expect(() => buildChatCompletionsUrl('not-a-url')).toThrow(LLMProviderError);
    expect(() => buildChatCompletionsUrl('ftp://example.com/v1')).toThrow(LLMProviderError);
  });
});

describe('Provider selection & config validation', () => {
  it('defaults to gemini and selects openai-compatible when configured', () => {
    expect(getLLMProviderType(undefined)).toBe('gemini');
    expect(getLLMProviderType({ LLM_PROVIDER: 'gemini' })).toBe('gemini');
    expect(getLLMProviderType({ LLM_PROVIDER: 'openai-compatible' })).toBe('openai-compatible');
    expect(() => getLLMProviderType({ LLM_PROVIDER: 'unknown-provider' })).toThrow(
      LLMProviderError,
    );
  });

  it('instantiates GeminiProvider or OpenAICompatibleProvider via factory with stage model overrides', () => {
    const gemini = createLLMProvider({ GEMINI_API_KEY: 'test-key' }, 'fast');
    expect(gemini).toBeInstanceOf(GeminiProvider);

    const compatFast = createLLMProvider(
      {
        LLM_PROVIDER: 'openai-compatible',
        LLM_BASE_URL: 'https://api.groq.com/openai/v1',
        LLM_API_KEY: 'gsk-test',
        LLM_MODEL: 'llama-3.3-70b-versatile',
        LLM_FAST_MODEL: 'llama-3.1-8b-instant',
      },
      'fast',
    );
    expect(compatFast).toBeInstanceOf(OpenAICompatibleProvider);
    expect(compatFast.model).toBe('llama-3.1-8b-instant');

    const compatDeep = createLLMProvider(
      {
        LLM_PROVIDER: 'openai-compatible',
        LLM_BASE_URL: 'https://api.groq.com/openai/v1',
        LLM_API_KEY: 'gsk-test',
        LLM_MODEL: 'llama-3.3-70b-versatile',
        LLM_DEEP_MODEL: 'qwen-qwq-32b',
      },
      'deep',
    );
    expect(compatDeep.model).toBe('qwen-qwq-32b');
  });

  it('validates missing/invalid OpenAI-compatible env vars cleanly', () => {
    expect(() =>
      getOpenAICompatibleConfig({ LLM_PROVIDER: 'openai-compatible', LLM_MODEL: 'm' }, 'deep'),
    ).toThrow(LLMProviderError);
    expect(() =>
      getOpenAICompatibleConfig(
        { LLM_PROVIDER: 'openai-compatible', LLM_BASE_URL: 'https://api.groq.com/openai/v1' },
        'deep',
      ),
    ).toThrow(LLMProviderError);
    expect(() =>
      getOpenAICompatibleConfig(
        {
          LLM_PROVIDER: 'openai-compatible',
          LLM_BASE_URL: 'https://api.groq.com/openai/v1',
          LLM_MODEL: 'm',
          LLM_JSON_MODE: 'bad_mode',
        },
        'deep',
      ),
    ).toThrow(LLMProviderError);
    expect(() =>
      getOpenAICompatibleConfig(
        {
          LLM_PROVIDER: 'openai-compatible',
          LLM_BASE_URL: 'https://api.groq.com/openai/v1',
          LLM_MODEL: 'm',
          LLM_TIMEOUT_MS: '50',
        },
        'deep',
      ),
    ).toThrow(LLMProviderError);
    expect(() =>
      getOpenAICompatibleConfig(
        {
          LLM_PROVIDER: 'openai-compatible',
          LLM_BASE_URL: 'https://api.groq.com/openai/v1',
          LLM_MODEL: 'm',
          LLM_MAX_OUTPUT_TOKENS: '10',
        },
        'deep',
      ),
    ).toThrow(LLMProviderError);
  });
});

describe('OpenAICompatibleProvider', () => {
  it('sends Authorization Bearer header (never in URL), handles json_object / json_schema / prompt_only, caps tokens, and respects includeTemperature', async () => {
    const fetchSpy = vi.fn().mockImplementation(async () => makeOkCompletion('{"ok":true}'));
    const baseReq = {
      requestId: 'req-oai-1',
      systemInstruction: 'Return JSON.',
      userContent: 'Analyze project.',
      jsonSchema: { type: 'object', properties: { ok: { type: 'boolean' } } },
      temperature: 0.2,
      maxOutputTokens: 12_288,
    };

    // json_object (default) with max token cap and includeTemperature: false
    const pJsonObj = new OpenAICompatibleProvider({
      baseUrl: 'https://api.groq.com/openai/v1',
      apiKey: 'secret-token-never-logged',
      model: 'llama-3.3-70b-versatile',
      maxOutputTokensCap: 4096,
      includeTemperature: false,
      fetchFn: fetchSpy,
    });
    const res1 = await pJsonObj.generateStructuredJson(baseReq);
    expect(res1.rawText).toBe('{"ok":true}');
    const [url1, init1] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url1).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(url1).not.toContain('secret-token');
    expect((init1.headers as Record<string, string>).Authorization).toBe(
      'Bearer secret-token-never-logged',
    );
    const body1 = JSON.parse(String(init1.body)) as Record<string, unknown>;
    expect(body1.response_format).toEqual({ type: 'json_object' });
    expect(body1.max_tokens).toBe(4096);
    expect('temperature' in body1).toBe(false);

    // json_schema mode
    const pSchema = new OpenAICompatibleProvider({
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: 'or-key',
      model: 'openai/gpt-4o-mini',
      jsonMode: 'json_schema',
      fetchFn: fetchSpy,
    });
    await pSchema.generateStructuredJson(baseReq);
    const body2 = JSON.parse(String((fetchSpy.mock.calls[1] as [string, RequestInit])[1].body));
    expect(body2.response_format.type).toBe('json_schema');
    expect(body2.temperature).toBe(0.2);

    // prompt_only mode omits response_format entirely
    const pPromptOnly = new OpenAICompatibleProvider({
      baseUrl: 'https://api.together.xyz/v1',
      apiKey: 'tg-key',
      model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      jsonMode: 'prompt_only',
      fetchFn: fetchSpy,
    });
    await pPromptOnly.generateStructuredJson(baseReq);
    const body3 = JSON.parse(String((fetchSpy.mock.calls[2] as [string, RequestInit])[1].body));
    expect('response_format' in body3).toBe(false);
    expect(body3.messages[0].content).toContain('JSON Schema');
  });

  it('maps missing key, auth errors, 429 retries, 503, timeouts, length truncation, content_filter, empty, and bad JSON', async () => {
    const req = {
      requestId: 'req-err',
      systemInstruction: 'Return JSON.',
      userContent: 'Hello',
      jsonSchema: { type: 'object' },
    };

    // Missing API key
    await expect(
      new OpenAICompatibleProvider({
        baseUrl: 'https://api.groq.com/openai/v1',
        model: 'm',
      }).generateStructuredJson(req),
    ).rejects.toMatchObject({ code: 'LLM_NOT_CONFIGURED', statusCode: 503 });

    // 401 auth error (no retry)
    const authFetch = vi.fn().mockResolvedValue(new Response('unauthorized', { status: 401 }));
    await expect(
      new OpenAICompatibleProvider({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'bad',
        model: 'm',
        fetchFn: authFetch,
      }).generateStructuredJson(req),
    ).rejects.toMatchObject({ code: 'LLM_AUTH_ERROR' });
    expect(authFetch).toHaveBeenCalledTimes(1);

    // 429 retries once and surfaces LLM_RATE_LIMITED
    const rateFetch = vi
      .fn()
      .mockImplementation(async () => new Response('rate limit', { status: 429 }));
    await expect(
      new OpenAICompatibleProvider({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'k',
        model: 'm',
        fetchFn: rateFetch,
        sleepFn: async () => undefined,
      }).generateStructuredJson(req),
    ).rejects.toMatchObject({ code: 'LLM_RATE_LIMITED', statusCode: 429 });
    expect(rateFetch).toHaveBeenCalledTimes(2);

    // AbortError -> LLM_TIMEOUT (504)
    const abortErr = new Error('aborted');
    abortErr.name = 'AbortError';
    await expect(
      new OpenAICompatibleProvider({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'k',
        model: 'm',
        fetchFn: vi.fn().mockRejectedValue(abortErr),
      }).generateStructuredJson(req),
    ).rejects.toMatchObject({ code: 'LLM_TIMEOUT', statusCode: 504 });

    // finish_reason: length -> LLM_INCOMPLETE_RESPONSE
    await expect(
      new OpenAICompatibleProvider({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'k',
        model: 'm',
        fetchFn: vi.fn().mockResolvedValue(makeOkCompletion('{"partial":', 'length')),
      }).generateStructuredJson(req),
    ).rejects.toMatchObject({ code: 'LLM_INCOMPLETE_RESPONSE', statusCode: 502 });

    // finish_reason: content_filter -> LLM_BLOCKED_RESPONSE
    await expect(
      new OpenAICompatibleProvider({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'k',
        model: 'm',
        fetchFn: vi.fn().mockResolvedValue(makeOkCompletion('', 'content_filter')),
      }).generateStructuredJson(req),
    ).rejects.toMatchObject({ code: 'LLM_BLOCKED_RESPONSE', statusCode: 502 });

    // Empty content -> LLM_EMPTY_RESPONSE
    await expect(
      new OpenAICompatibleProvider({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'k',
        model: 'm',
        fetchFn: vi.fn().mockResolvedValue(makeOkCompletion('   ', 'stop')),
      }).generateStructuredJson(req),
    ).rejects.toMatchObject({ code: 'LLM_EMPTY_RESPONSE', statusCode: 502 });

    // Malformed provider response JSON -> LLM_INVALID_JSON
    await expect(
      new OpenAICompatibleProvider({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'k',
        model: 'm',
        fetchFn: vi.fn().mockResolvedValue(new Response('{bad', { status: 200 })),
      }).generateStructuredJson(req),
    ).rejects.toMatchObject({ code: 'LLM_INVALID_JSON', statusCode: 502 });
  });

  it('powers POST /api/project-understanding via env without changing route/service code', async () => {
    const contextJson = JSON.stringify({
      projectTitle: 'Portfolio Site',
      projectType: 'Website',
      domain: 'Personal branding',
      subdomain: null,
      primaryObjective: {
        description: 'Showcase projects online.',
        problemAddressed: null,
        intendedOutcome: null,
        basis: 'explicit',
        evidence: 'portfolio website',
      },
      targetUsers: [],
      secondaryUsers: [],
      stakeholders: [],
      primaryWorkflows: [],
      coreConcepts: [],
      projectCharacteristics: [],
      contextualConsiderations: [],
      unknowns: [],
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue(makeOkCompletion(contextJson));
    try {
      const app = createApp();
      const response = await app.request(
        '/api/project-understanding',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectRequest: 'I need a personal portfolio website to showcase my projects.',
            analysisMode: 'essential',
          }),
        },
        {
          LLM_PROVIDER: 'openai-compatible',
          LLM_BASE_URL: 'https://api.groq.com/openai/v1',
          LLM_API_KEY: 'gsk-test',
          LLM_MODEL: 'llama-3.3-70b-versatile',
        },
      );
      expect(response.status).toBe(200);
      const parsed = projectUnderstandingResponseSchema.parse(await response.json());
      expect(parsed.data.meta.provider).toBe('openai-compatible');
      expect(parsed.data.meta.model).toBe('llama-3.3-70b-versatile');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
