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

export const DEFAULT_DISCOVERY_ESSENTIAL_MAX_TOKENS = 4096;
export const DEFAULT_DISCOVERY_DEEP_MAX_TOKENS = 6144;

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

    // 2. Call existing LLMProvider abstraction (inherits deadline, retries, metadata checks, thought filtering).
    const llmResult = await this.llmProvider.generateStructuredJson({
      requestId,
      systemInstruction: prompt.systemInstruction,
      userContent: prompt.userContent,
      jsonSchema: REQUIREMENT_DISCOVERY_JSON_SCHEMA,
      temperature: 0.1,
      maxOutputTokens:
        analysisMode === 'deep' ? this.deepMaxOutputTokens : this.essentialMaxOutputTokens,
    });

    // 3. Safe JSON parse.
    const parsedJson = parseJsonSafely(llmResult.rawText);

    // 4. Runtime Zod validation (log issue paths & codes only — never raw values or prompt).
    const validated = rawRequirementDiscoveryOutputSchema.safeParse(parsedJson);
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

    // 5. Deterministic evidence verification, deduplication, cycle removal & summary counts.
    const normalized = normalizeDiscoveryOutput(validated.data, trimmedRequest);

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
