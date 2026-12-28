import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getDeepGeminiConfig,
  getFastGeminiConfig,
  getGeminiConfig,
} from '../src/config/env.js';
import {
  GeminiProvider,
  type GeminiThinkingLevel,
} from '../src/providers/llm/gemini.provider.js';
import { LLMProviderError } from '../src/providers/llm/llm-provider.interface.js';

const baseRequest = {
  requestId: 'req-diag-001',
  systemInstruction: 'Return JSON.',
  userContent: 'Build a sample app.',
  jsonSchema: { type: 'object', properties: { ok: { type: 'boolean' } } },
};

describe('GeminiProvider', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls globalThis.fetch with global receiver when no fetchFn is injected (workerd Illegal invocation regression)', async () => {
    const originalFetch = globalThis.fetch;
    const strictFetch = function (
      this: unknown,
      _input: RequestInfo | URL,
      _init?: RequestInit,
    ): Promise<Response> {
      if (this !== globalThis) {
        return Promise.reject(
          new TypeError("Illegal invocation: function called with incorrect 'this' reference"),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"projectTitle":"Bound OK"}' }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    };

    globalThis.fetch = strictFetch as typeof fetch;
    try {
      const provider = new GeminiProvider({
        apiKey: 'secret-test-key',
        model: 'gemini-3.8-flash',
        sleepFn: async () => undefined,
      });

      const result = await provider.generateStructuredJson(baseRequest);
      expect(result.rawText).toBe('{"projectTitle":"Bound OK"}');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('calls injected fetchFn with x-goog-api-key header and returns text', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '{"projectTitle":"Test App"}' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new GeminiProvider({
      apiKey: 'secret-test-key',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
      sleepFn: async () => undefined,
    });

    const result = await provider.generateStructuredJson(baseRequest);

    expect(result.rawText).toBe('{"projectTitle":"Test App"}');
    expect(result.provider).toBe('gemini');
    expect(result.model).toBe('gemini-3.8-flash');

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain('/models/gemini-3.8-flash:generateContent');
    expect(String(url)).not.toContain('secret-test-key');
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('secret-test-key');
    const sentBody = JSON.parse(String(init?.body)) as {
      generationConfig: { responseMimeType: string; responseJsonSchema: unknown };
    };
    expect(sentBody.generationConfig.responseMimeType).toBe('application/json');
    expect(sentBody.generationConfig.responseJsonSchema).toEqual(baseRequest.jsonSchema);
  });

  it('classifies local network errors distinctly as LLM_NETWORK_ERROR and logs safely', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('network down'));

    const provider = new GeminiProvider({
      apiKey: 'secret-test-key',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
      maxRetries: 1,
      sleepFn: async () => undefined,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_NETWORK_ERROR',
      statusCode: 503,
      retryable: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const logged = warnSpy.mock.calls.map((args) => String(args[0])).join('\n');
    expect(logged).toContain('"requestId":"req-diag-001"');
    expect(logged).toContain('"provider":"gemini"');
    expect(logged).toContain('"model":"gemini-3.8-flash"');
    expect(logged).toContain('"errorCategory":"LLM_NETWORK_ERROR"');
    expect(logged).toContain('"attempt":1');
    expect(logged).toContain('"durationMs":');
    expect(logged).not.toContain('secret-test-key');
    expect(logged).not.toContain('x-goog-api-key');
    expect(logged).not.toContain('Build a sample app.');
  });

  it('does NOT retry Illegal invocation runtime errors and categorizes them distinctly', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Illegal invocation'));

    const provider = new GeminiProvider({
      apiKey: 'secret-test-key',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
      maxRetries: 1,
      sleepFn: async () => undefined,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_NETWORK_ERROR',
      statusCode: 503,
      retryable: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
      '"errorCategory":"FETCH_ILLEGAL_INVOCATION"',
    );
  });

  it('fails immediately with LLM_NOT_CONFIGURED when API key is missing', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const provider = new GeminiProvider({
      apiKey: '',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_NOT_CONFIGURED',
      statusCode: 503,
      retryable: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does NOT retry authentication failures (401/403)', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('{"error":"sensitive upstream text"}', { status: 401 }));

    const provider = new GeminiProvider({
      apiKey: 'bad-key',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
      maxRetries: 1,
      sleepFn: async () => undefined,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_AUTH_ERROR',
      statusCode: 502,
      retryable: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const logged = String(warnSpy.mock.calls[0]?.[0]);
    expect(logged).toContain('"httpStatus":401');
    expect(logged).not.toContain('sensitive upstream text');
    expect(logged).not.toContain('bad-key');
  });

  it('retries once on 429 rate limit and surfaces LLM_RATE_LIMITED if exhausted', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('{}', { status: 429 }))
      .mockResolvedValueOnce(new Response('{}', { status: 429 }));

    const provider = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
      maxRetries: 1,
      sleepFn: async () => undefined,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_RATE_LIMITED',
      statusCode: 429,
      retryable: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('maps AbortError to LLM_TIMEOUT (504)', async () => {
    const abortError = new Error('Aborted');
    abortError.name = 'AbortError';
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(abortError);

    const provider = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_TIMEOUT',
      statusCode: 504,
      retryable: true,
    });
  });

  it('maps repeated 503 responses to LLM_UNAVAILABLE (distinct from LLM_NETWORK_ERROR)', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('unavailable', { status: 503 }));

    const provider = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
      maxRetries: 1,
      sleepFn: async () => undefined,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_UNAVAILABLE',
      statusCode: 503,
      upstreamStatus: 503,
      retryable: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('succeeds on bounded retry after a temporary 503 and logs retryDelayMs', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const sleepMock = vi.fn().mockResolvedValue(undefined);
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"projectTitle":"Recovered"}' }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const provider = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
      maxRetries: 1,
      sleepFn: sleepMock,
    });

    const result = await provider.generateStructuredJson(baseRequest);
    expect(result.rawText).toBe('{"projectTitle":"Recovered"}');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sleepMock).toHaveBeenCalledTimes(1);

    const log = JSON.parse(String(warnSpy.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(log.httpStatus).toBe(503);
    expect(log.errorCategory).toBe('LLM_UNAVAILABLE');
    expect(log.attempt).toBe(1);
    expect(typeof log.retryDelayMs).toBe('number');
  });

  it('skips retry immediately when 429 Retry-After exceeds remaining deadline budget', async () => {
    const sleepMock = vi.fn().mockResolvedValue(undefined);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('{}', {
        status: 429,
        headers: { 'Retry-After': '60' },
      }),
    );

    const provider = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-3.8-flash',
      timeoutMs: 20_000,
      fetchFn: fetchMock,
      maxRetries: 1,
      sleepFn: sleepMock,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_RATE_LIMITED',
      statusCode: 429,
      upstreamStatus: 429,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleepMock).not.toHaveBeenCalled();
  });

  it('distinguishes upstream 502 and 504 from local timeout', async () => {
    const badGateway = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-3.8-flash',
      fetchFn: vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 502 })),
      maxRetries: 0,
    });
    await expect(badGateway.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_BAD_GATEWAY',
      statusCode: 502,
      upstreamStatus: 502,
    });

    const upstreamTimeout = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-3.8-flash',
      fetchFn: vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 504 })),
      maxRetries: 0,
    });
    await expect(upstreamTimeout.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_UPSTREAM_TIMEOUT',
      statusCode: 504,
      upstreamStatus: 504,
    });
  });

  it('enforces overall deadline so a slow 503 near timeout does not retry into a blind hang', async () => {
    vi.useFakeTimers();
    try {
      const sleepMock = vi.fn().mockResolvedValue(undefined);
      const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => {
        vi.advanceTimersByTime(19_800);
        return new Response('busy', { status: 503 });
      });

      const provider = new GeminiProvider({
        apiKey: 'valid-key',
        model: 'gemini-3.8-flash',
        timeoutMs: 20_000,
        fetchFn: fetchMock,
        maxRetries: 1,
        sleepFn: sleepMock,
      });

      await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
        code: 'LLM_UNAVAILABLE',
        statusCode: 503,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(sleepMock).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('maps invalid JSON response envelope to LLM_INVALID_JSON (502) without retrying', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('{bad-json', { status: 200 }));

    const provider = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
      maxRetries: 1,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_INVALID_JSON',
      statusCode: 502,
      retryable: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('excludes thinking parts and extracts only non-thinking JSON text', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  { thought: true, text: 'Internal reasoning: do not include this in JSON!' },
                  { text: '{"projectTitle":"Clean Output"}' },
                ],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 100,
            candidatesTokenCount: 20,
            thoughtsTokenCount: 80,
            totalTokenCount: 200,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-helium',
      fetchFn: fetchMock,
    });

    const result = await provider.generateStructuredJson(baseRequest);
    expect(result.rawText).toBe('{"projectTitle":"Clean Output"}');
    expect(result.rawText).not.toContain('Internal reasoning');
  });

  it('rejects MAX_TOKENS truncated response as LLM_INCOMPLETE_RESPONSE before JSON parsing and logs token usage', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'MAX_TOKENS',
              content: {
                parts: [{ text: '{"projectTitle":"Truncated...' }],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 1807,
            candidatesTokenCount: 606,
            thoughtsTokenCount: 1194,
            totalTokenCount: 3607,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-helium',
      fetchFn: fetchMock,
      maxRetries: 1,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_INCOMPLETE_RESPONSE',
      statusCode: 502,
      retryable: false,
      upstreamStatus: 200,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const log = JSON.parse(String(warnSpy.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(log.finishReason).toBe('MAX_TOKENS');
    expect(log.truncated).toBe(true);
    expect(typeof log.startedAt).toBe('string');
    expect(typeof log.completedAt).toBe('string');
    expect(log.candidateCount).toBe(1);
    expect(log.hasText).toBe(true);
    expect(log.errorCategory).toBe('LLM_INCOMPLETE_RESPONSE');
    expect(log.promptTokenCount).toBe(1807);
    expect(log.candidatesTokenCount).toBe(606);
    expect(log.thoughtsTokenCount).toBe(1194);
    expect(log.totalTokenCount).toBe(3607);
    expect(JSON.stringify(log)).not.toContain('Truncated...');
  });

  it('rejects promptFeedback.blockReason as LLM_BLOCKED_RESPONSE without retrying', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          promptFeedback: { blockReason: 'SAFETY' },
          candidates: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-helium',
      fetchFn: fetchMock,
      maxRetries: 1,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_BLOCKED_RESPONSE',
      statusCode: 502,
      retryable: false,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each(['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'])(
    'rejects finishReason=%s as LLM_BLOCKED_RESPONSE without retrying',
    async (finishReason) => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [{ finishReason, content: { parts: [{ text: '{}' }] } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const provider = new GeminiProvider({
        apiKey: 'valid-key',
        model: 'gemini-helium',
        fetchFn: fetchMock,
        maxRetries: 1,
      });

      await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
        code: 'LLM_BLOCKED_RESPONSE',
        statusCode: 502,
        retryable: false,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it('treats empty candidates array and thinking-only parts as LLM_EMPTY_RESPONSE', async () => {
    const emptyCandidates = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-helium',
      fetchFn: vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ candidates: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    });
    await expect(emptyCandidates.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_EMPTY_RESPONSE',
      statusCode: 502,
    });

    const thoughtOnly = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-helium',
      fetchFn: vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              { finishReason: 'STOP', content: { parts: [{ thought: true, text: 'thinking' }] } },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    });
    await expect(thoughtOnly.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_EMPTY_RESPONSE',
      statusCode: 502,
    });
  });

  it('maps empty candidate text to LLM_EMPTY_RESPONSE', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ candidates: [{ content: { parts: [] } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const provider = new GeminiProvider({
      apiKey: 'valid-key',
      model: 'gemini-3.8-flash',
      fetchFn: fetchMock,
    });

    try {
      await provider.generateStructuredJson(baseRequest);
      expect.fail('Expected LLMProviderError');
    } catch (err) {
      expect(err).toBeInstanceOf(LLMProviderError);
      expect((err as LLMProviderError).code).toBe('LLM_EMPTY_RESPONSE');
      expect((err as LLMProviderError).statusCode).toBe(502);
    }
  });

  it.each<GeminiThinkingLevel>(['MINIMAL', 'LOW', 'MEDIUM', 'HIGH'])(
    'transmits thinkingConfig.thinkingLevel=%s without thinkingBudget and preserves JSON schema config',
    async (thinkingLevel) => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: 'STOP',
                content: { parts: [{ text: '{"ok":true}' }] },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const provider = new GeminiProvider({
        apiKey: 'secret-test-key',
        model: 'gemini-helium',
        thinkingLevel,
        fetchFn: fetchMock,
      });

      const result = await provider.generateStructuredJson(baseRequest);
      expect(result.rawText).toBe('{"ok":true}');
      expect(provider.thinkingLevel).toBe(thinkingLevel);

      const [, init] = fetchMock.mock.calls[0]!;
      const sentBody = JSON.parse(String(init?.body)) as {
        generationConfig: {
          responseMimeType: string;
          responseJsonSchema: unknown;
          thinkingConfig: Record<string, unknown>;
        };
      };

      expect(sentBody.generationConfig.thinkingConfig).toEqual({ thinkingLevel });
      expect(sentBody.generationConfig.thinkingConfig).not.toHaveProperty('thinkingBudget');
      expect(sentBody.generationConfig.thinkingConfig).not.toHaveProperty('thinking_budget');
      expect(sentBody.generationConfig.responseMimeType).toBe('application/json');
      expect(sentBody.generationConfig.responseJsonSchema).toEqual(baseRequest.jsonSchema);
    },
  );

  it('defaults thinkingLevel to LOW in both GeminiProvider and getGeminiConfig when unset', async () => {
    const config = getGeminiConfig({
      GEMINI_API_KEY: 'secret-test-key',
      GEMINI_MODEL: 'gemini-helium',
      GEMINI_TIMEOUT_MS: '20000',
    });
    expect(config.model).toBe('gemini-helium');
    expect(config.thinkingLevel).toBe('LOW');
    expect(config.timeoutMs).toBe(20_000);

    const blankConfig = getGeminiConfig({
      GEMINI_THINKING_LEVEL: '   ',
    });
    expect(blankConfig.thinkingLevel).toBe('LOW');

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: { parts: [{ text: '{"ok":true}' }] },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new GeminiProvider({
      apiKey: 'secret-test-key',
      model: 'gemini-helium',
      fetchFn: fetchMock,
    });

    await provider.generateStructuredJson(baseRequest);
    const [, init] = fetchMock.mock.calls[0]!;
    const sentBody = JSON.parse(String(init?.body)) as {
      generationConfig: {
        thinkingConfig: { thinkingLevel: string };
      };
    };
    expect(sentBody.generationConfig.thinkingConfig.thinkingLevel).toBe('LOW');
  });

  it('normalizes valid lowercase GEMINI_THINKING_LEVEL values in getGeminiConfig', () => {
    expect(getGeminiConfig({ GEMINI_THINKING_LEVEL: 'low' }).thinkingLevel).toBe('LOW');
    expect(getGeminiConfig({ GEMINI_THINKING_LEVEL: ' medium ' }).thinkingLevel).toBe('MEDIUM');
  });

  it.each(['ULTRA', 'INVALID', 'OFF', '0', 'NONE'])(
    'rejects invalid GEMINI_THINKING_LEVEL=%s with LLM_INVALID_CONFIG without exposing API keys',
    (invalidValue) => {
      const secretKey = 'AIza-SUPER-SECRET-TEST-KEY';
      let caught: unknown;
      try {
        getGeminiConfig({
          GEMINI_API_KEY: secretKey,
          GEMINI_MODEL: 'gemini-helium',
          GEMINI_THINKING_LEVEL: invalidValue,
        });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(LLMProviderError);
      const error = caught as LLMProviderError;
      expect(error.code).toBe('LLM_INVALID_CONFIG');
      expect(error.statusCode).toBe(500);
      expect(error.retryable).toBe(false);
      expect(error.message).toContain('MINIMAL, LOW, MEDIUM, HIGH');
      expect(error.message).not.toContain(secretKey);

      expect(
        () =>
          new GeminiProvider({
            apiKey: secretKey,
            model: 'gemini-helium',
            thinkingLevel: invalidValue as GeminiThinkingLevel,
          }),
      ).toThrowError(LLMProviderError);
    },
  );

  it('logs safe success diagnostics including model, thinkingLevel, duration, status, finishReason, and token counts', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: { parts: [{ text: '{"projectTitle":"Private Project Title"}' }] },
            },
          ],
          usageMetadata: {
            promptTokenCount: 2049,
            candidatesTokenCount: 1273,
            thoughtsTokenCount: 0,
            totalTokenCount: 3322,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new GeminiProvider({
      apiKey: 'secret-test-key',
      model: 'gemini-helium',
      thinkingLevel: 'LOW',
      fetchFn: fetchMock,
    });

    await provider.generateStructuredJson(baseRequest);

    expect(infoSpy).toHaveBeenCalledTimes(1);
    const rawLog = String(infoSpy.mock.calls[0]?.[0]);
    const parsed = JSON.parse(rawLog) as Record<string, unknown>;
    expect(parsed.requestId).toBe('req-diag-001');
    expect(parsed.provider).toBe('gemini');
    expect(parsed.model).toBe('gemini-helium');
    expect(parsed.thinkingLevel).toBe('LOW');
    expect(parsed.httpStatus).toBe(200);
    expect(parsed.finishReason).toBe('STOP');
    expect(parsed.truncated).toBe(false);
    expect(typeof parsed.startedAt).toBe('string');
    expect(typeof parsed.completedAt).toBe('string');
    expect(parsed.errorCategory).toBe('NONE');
    expect(parsed.promptTokenCount).toBe(2049);
    expect(parsed.candidatesTokenCount).toBe(1273);
    expect(parsed.thoughtsTokenCount).toBe(0);
    expect(parsed.totalTokenCount).toBe(3322);
    expect(typeof parsed.durationMs).toBe('number');
    expect(rawLog).not.toContain('secret-test-key');
    expect(rawLog).not.toContain('x-goog-api-key');
    expect(rawLog).not.toContain('Build a sample app.');
    expect(rawLog).not.toContain('Private Project Title');
  });

  it('includes thinkingLevel in error diagnostic logs', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('busy', { status: 503 }));

    const provider = new GeminiProvider({
      apiKey: 'secret-test-key',
      model: 'gemini-helium',
      thinkingLevel: 'HIGH',
      fetchFn: fetchMock,
      maxRetries: 0,
    });

    await expect(provider.generateStructuredJson(baseRequest)).rejects.toMatchObject({
      code: 'LLM_UNAVAILABLE',
    });

    const parsed = JSON.parse(String(warnSpy.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(parsed.model).toBe('gemini-helium');
    expect(parsed.thinkingLevel).toBe('HIGH');
    expect(parsed.httpStatus).toBe(503);
    expect(parsed.errorCategory).toBe('LLM_UNAVAILABLE');
  });

  it('omits thinkingConfig completely when thinkingLevel is null (Stage 1 Flash-Lite)', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: { parts: [{ text: '{"ok":true}' }] },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new GeminiProvider({
      apiKey: 'secret-test-key',
      model: 'gemini-3.5-flash-lite',
      thinkingLevel: null,
      fetchFn: fetchMock,
    });

    await provider.generateStructuredJson(baseRequest);
    const [, init] = fetchMock.mock.calls[0]!;
    const sentBody = JSON.parse(String(init?.body)) as {
      generationConfig: Record<string, unknown>;
    };
    expect(sentBody.generationConfig).not.toHaveProperty('thinkingConfig');
    expect(sentBody.generationConfig.responseMimeType).toBe('application/json');
    expect(sentBody.generationConfig.responseJsonSchema).toEqual(baseRequest.jsonSchema);
  });

  it('resolves separate Stage 1 (fast) and Stage 2 (deep) configs and rejects out-of-range timeouts', () => {
    const fast = getFastGeminiConfig({ GEMINI_API_KEY: 'secret-key' });
    expect(fast.model).toBe('gemini-3.5-flash-lite');
    expect(fast.thinkingLevel).toBeNull();
    expect(fast.timeoutMs).toBe(20_000);

    const deep = getDeepGeminiConfig({ GEMINI_API_KEY: 'secret-key' });
    expect(deep.model).toBe('gemini-helium');
    expect(deep.thinkingLevel).toBe('LOW');
    expect(deep.timeoutMs).toBe(120_000);

    const customDeep = getDeepGeminiConfig({
      GEMINI_API_KEY: 'secret-key',
      GEMINI_DEEP_MODEL: 'gemini-helium',
      GEMINI_DEEP_THINKING_LEVEL: 'LOW',
      GEMINI_DEEP_TIMEOUT_MS: '95000',
    });
    expect(customDeep.timeoutMs).toBe(95_000);

    // Must not silently fall back on invalid timeout values
    expect(() =>
      getDeepGeminiConfig({
        GEMINI_DEEP_TIMEOUT_MS: '250000',
      }),
    ).toThrowError(LLMProviderError);
    expect(() =>
      getFastGeminiConfig({
        GEMINI_FAST_TIMEOUT_MS: '500',
      }),
    ).toThrowError(LLMProviderError);
    expect(() =>
      getDeepGeminiConfig({
        GEMINI_DEEP_TIMEOUT_MS: 'not-a-number',
      }),
    ).toThrowError(LLMProviderError);
  });
});
