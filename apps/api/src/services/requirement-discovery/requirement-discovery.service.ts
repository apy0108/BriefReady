import { rawRequirementDiscoveryOutputSchema } from '../../validators/requirement-discovery.schema.js';
import { type LLMProvider, LLMProviderError } from '../../providers/llm/llm-provider.interface.js';
import { normalizeDiscoveryOutput } from './requirement-discovery.normalizer.js';
import {
  buildRequirementDiscoveryPrompt,
  REQUIREMENT_DISCOVERY_JSON_SCHEMA,
  REQUIREMENT_DISCOVERY_PROMPT_VERSION,
} from './requirement-discovery.prompt.js';
import type {
  AnalysisMode,
  ProjectContext,
  RequirementDiscoveryData,
} from './requirement-discovery.types.js';

/**
 * gemini-helium shares maxOutputTokens across thinking and candidate output tokens.
 * The previous 4,096 / 6,144 Phase 3 budget truncated 10–16 requirement Stage A–F
 * discovery payloads with finishReason: MAX_TOKENS (LLM_INCOMPLETE_RESPONSE).
 * Aligning to 8,192 / 12,288 matches Phases 7 & 8 while keeping timeout unchanged.
 */
export const DEFAULT_DISCOVERY_ESSENTIAL_MAX_TOKENS = 8_192;
export const DEFAULT_DISCOVERY_DEEP_MAX_TOKENS = 12_288;

export interface DiscoveryTokenBudgets {
  essentialMaxOutputTokens?: number;
  deepMaxOutputTokens?: number;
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

export class RequirementDiscoveryService {
  private readonly essentialMaxOutputTokens: number;
  private readonly deepMaxOutputTokens: number;

  constructor(
    private readonly llmProvider: LLMProvider,
    tokenBudgets: DiscoveryTokenBudgets = {},
  ) {
    this.essentialMaxOutputTokens =
      tokenBudgets.essentialMaxOutputTokens ?? DEFAULT_DISCOVERY_ESSENTIAL_MAX_TOKENS;
    this.deepMaxOutputTokens =
      tokenBudgets.deepMaxOutputTokens ?? DEFAULT_DISCOVERY_DEEP_MAX_TOKENS;
  }

  async discover(
    originalRequest: string,
    projectContext: ProjectContext,
    analysisMode: AnalysisMode,
    options?: { requestId?: string },
  ): Promise<RequirementDiscoveryData> {
    const requestId = options?.requestId ?? 'unknown';
    const trimmedRequest = originalRequest.trim().replace(/\r\n/g, '\n');

    // 1. Build compact, context-driven prompt.
    const prompt = buildRequirementDiscoveryPrompt(trimmedRequest, projectContext, analysisMode);

    const maxOutputTokens =
      analysisMode === 'deep' ? this.deepMaxOutputTokens : this.essentialMaxOutputTokens;
    const requestStartedAt = new Date().toISOString();
    const startedAt = Date.now();
    console.info(
      JSON.stringify({
        requestId,
        phase: 'phase4_requirement_discovery',
        stage: 'requirement_discovery_start',
        provider: this.llmProvider.name,
        model: this.llmProvider.model,
        requestStartedAt,
        analysisMode,
        promptChars: prompt.systemInstruction.length + prompt.userContent.length,
        maxOutputTokens,
      }),
    );

    // 2. Call existing LLMProvider abstraction (inherits deadline, retries, metadata checks, thought filtering).
    let llmResult;
    try {
      llmResult = await this.llmProvider.generateStructuredJson({
        requestId,
        systemInstruction: prompt.systemInstruction,
        userContent: prompt.userContent,
        jsonSchema: REQUIREMENT_DISCOVERY_JSON_SCHEMA,
        temperature: 0.1,
        maxOutputTokens,
      });
    } catch (err) {
      console.warn(
        JSON.stringify({
          requestId,
          phase: 'phase4_requirement_discovery',
          stage: 'requirement_discovery_provider_error',
          provider: this.llmProvider.name,
          model: this.llmProvider.model,
          requestStartedAt,
          completedAt: new Date().toISOString(),
          httpStatus: err instanceof LLMProviderError ? err.statusCode : null,
          errorCategory: err instanceof LLMProviderError ? err.code : 'UNKNOWN_ERROR',
          durationMs: Date.now() - startedAt,
        }),
      );
      throw err;
    }

    // 3. Safe JSON parse.
    const textLength = llmResult.rawText.length;
    const parsedJson = parseJsonSafely(llmResult.rawText);

    // 4. Runtime Zod validation (log issue paths & codes only — never raw values or prompt).
    const validated = rawRequirementDiscoveryOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      console.warn(
        JSON.stringify({
          requestId,
          phase: 'phase4_requirement_discovery',
          stage: 'requirement_discovery_validation',
          provider: llmResult.provider,
          model: llmResult.model,
          textLength,
          jsonValid: true,
          zodValid: false,
          errorCategory: 'LLM_SCHEMA_VALIDATION_ERROR',
          durationMs: Date.now() - startedAt,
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

    // 5. Deterministic evidence verification, deduplication, cycle removal & summary counts.
    const normalized = normalizeDiscoveryOutput(validated.data, trimmedRequest);

    console.info(
      JSON.stringify({
        requestId,
        phase: 'phase4_requirement_discovery',
        stage: 'requirement_discovery_complete',
        provider: llmResult.provider,
        model: llmResult.model,
        textLength,
        requirementCount: normalized.discoveredRequirements.length,
        jsonValid: true,
        zodValid: true,
        durationMs: Date.now() - startedAt,
      }),
    );

    return {
      ...(normalized.projectScope !== undefined ? { projectScope: normalized.projectScope } : {}),
      discoveredRequirements: normalized.discoveredRequirements,
      discoverySummary: normalized.discoverySummary,
      importantDecisions: normalized.importantDecisions,
      ...(normalized.missingInformation !== undefined
        ? { missingInformation: normalized.missingInformation }
        : {}),
      ...(normalized.ambiguities !== undefined ? { ambiguities: normalized.ambiguities } : {}),
      dependencyInsights: normalized.dependencyInsights,
      ...(normalized.contradictions !== undefined
        ? { contradictions: normalized.contradictions }
        : {}),
      ...(normalized.risksAndConstraints !== undefined
        ? { risksAndConstraints: normalized.risksAndConstraints }
        : {}),
      discoveryWarnings: normalized.discoveryWarnings,
      meta: {
        analysisMode,
        provider: llmResult.provider,
        model: llmResult.model,
        promptVersion: REQUIREMENT_DISCOVERY_PROMPT_VERSION,
        unverifiedEvidenceDowngrades: normalized.unverifiedEvidenceDowngrades,
        duplicatesRemoved: normalized.duplicatesRemoved,
        invalidDependenciesRemoved: normalized.invalidDependenciesRemoved,
        circularDependenciesRemoved: normalized.circularDependenciesRemoved,
      },
    };
  }
}
