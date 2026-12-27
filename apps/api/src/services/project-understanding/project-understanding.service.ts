import { projectContextSchema } from '../../validators/project-understanding.schema.js';
import { type LLMProvider, LLMProviderError } from '../../providers/llm/llm-provider.interface.js';
import { normalizeProjectContext } from './project-context.normalizer.js';
import {
  buildProjectUnderstandingPrompt,
  PROJECT_CONTEXT_JSON_SCHEMA,
  PROJECT_UNDERSTANDING_PROMPT_VERSION,
} from './project-understanding.prompt.js';
import type {
  AnalysisMode,
  NormalizedProjectInput,
  ProjectUnderstandingData,
} from './project-understanding.types.js';

/**
 * Output token budgets include thinking tokens on reasoning/thinking Gemini models
 * (e.g. gemini-helium), so these values leave ample room for the full JSON response.
 */
export const DEFAULT_ESSENTIAL_MAX_OUTPUT_TOKENS = 4096;
export const DEFAULT_DEEP_MAX_OUTPUT_TOKENS = 6144;

export interface ProjectUnderstandingTokenBudgets {
  essentialMaxOutputTokens?: number;
  deepMaxOutputTokens?: number;
}

function normalizeInput(
  projectRequest: string,
  analysisMode: AnalysisMode,
): NormalizedProjectInput {
  const rawRequest = projectRequest.trim();
  const normalizedRequest = rawRequest.replace(/\r\n/g, '\n');

  return {
    rawRequest,
    normalizedRequest,
    analysisMode,
  };
}

function parseJsonSafely(rawText: string): unknown {
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  if (!unfenced) {
    throw new LLMProviderError({
      code: 'LLM_EMPTY_RESPONSE',
      message: 'The AI provider returned an empty response. Please try again.',
      statusCode: 502,
      retryable: true,
    });
  }

  try {
    return JSON.parse(unfenced) as unknown;
  } catch {
    throw new LLMProviderError({
      code: 'LLM_INVALID_JSON',
      message: 'The AI returned an invalid structured response.',
      statusCode: 502,
      retryable: false,
    });
  }
}

export class ProjectUnderstandingService {
  private readonly essentialMaxOutputTokens: number;
  private readonly deepMaxOutputTokens: number;

  constructor(
    private readonly llmProvider: LLMProvider,
    tokenBudgets: ProjectUnderstandingTokenBudgets = {},
  ) {
    this.essentialMaxOutputTokens =
      tokenBudgets.essentialMaxOutputTokens ?? DEFAULT_ESSENTIAL_MAX_OUTPUT_TOKENS;
    this.deepMaxOutputTokens = tokenBudgets.deepMaxOutputTokens ?? DEFAULT_DEEP_MAX_OUTPUT_TOKENS;
  }

  async understand(
    projectRequest: string,
    analysisMode: AnalysisMode,
    options?: { requestId?: string },
  ): Promise<ProjectUnderstandingData> {
    const requestId = options?.requestId ?? 'unknown';

    // 1. Input normalization
    const input = normalizeInput(projectRequest, analysisMode);

    // 2. Prompt construction
    const prompt = buildProjectUnderstandingPrompt(input.normalizedRequest, input.analysisMode);

    // 3. Structured LLM call (timeout governed by provider's overall deadline)
    const llmResult = await this.llmProvider.generateStructuredJson({
      requestId,
      systemInstruction: prompt.systemInstruction,
      userContent: prompt.userContent,
      jsonSchema: PROJECT_CONTEXT_JSON_SCHEMA,
      temperature: 0.1,
      maxOutputTokens:
        analysisMode === 'deep' ? this.deepMaxOutputTokens : this.essentialMaxOutputTokens,
    });

    // 4. Safe JSON parsing
    const parsedJson = parseJsonSafely(llmResult.rawText);

    // 5. Runtime Zod validation (log issue paths & codes only — never raw values)
    const validated = projectContextSchema.safeParse(parsedJson);
    if (!validated.success) {
      console.warn(
        JSON.stringify({
          requestId,
          provider: llmResult.provider,
          model: llmResult.model,
          errorCategory: 'LLM_SCHEMA_VALIDATION_ERROR',
          issues: validated.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            code: issue.code,
          })),
        }),
      );
      throw new LLMProviderError({
        code: 'LLM_SCHEMA_VALIDATION_ERROR',
        message: 'The AI response did not match the expected data structure.',
        statusCode: 502,
        retryable: false,
      });
    }

    // 6. Deterministic context normalization & source-quote check
    const normalized = normalizeProjectContext(validated.data, input.normalizedRequest);

    return {
      projectContext: normalized.projectContext,
      meta: {
        analysisMode: input.analysisMode,
        provider: llmResult.provider,
        model: llmResult.model,
        promptVersion: PROJECT_UNDERSTANDING_PROMPT_VERSION,
        unverifiedEvidenceDowngrades: normalized.unverifiedEvidenceDowngrades,
      },
    };
  }
}
