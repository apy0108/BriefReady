import { rawPrioritisationOutputSchema } from '@briefready/schemas';
import type {
  PrioritiseRequirementsRequest,
  RequirementPrioritisationReport,
} from '@briefready/shared-types';
import { type LLMProvider, LLMProviderError } from '../../providers/llm/llm-provider.interface.js';
import { normalizePrioritisationOutput } from './requirement-prioritisation.normalizer.js';
import {
  buildRequirementPrioritisationPrompt,
  REQUIREMENT_PRIORITISATION_JSON_SCHEMA,
  REQUIREMENT_PRIORITISATION_PROMPT_VERSION,
} from './requirement-prioritisation.prompt.js';
import { PRIORITY_WEIGHTS } from './requirement-prioritisation.types.js';

export const DEFAULT_PRIORITISATION_ESSENTIAL_MAX_TOKENS = 8_192;
export const DEFAULT_PRIORITISATION_DEEP_MAX_TOKENS = 12_288;

function parseJsonSafely(rawText: string): unknown {
  const unfenced = rawText
    .trim()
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

export class RequirementPrioritisationService {
  constructor(private readonly llmProvider: LLMProvider) {}

  async prioritise(
    input: PrioritiseRequirementsRequest,
    options?: { requestId?: string },
  ): Promise<RequirementPrioritisationReport> {
    const requestId = options?.requestId ?? 'unknown';
    const prompt = buildRequirementPrioritisationPrompt(input);
    const maxOutputTokens =
      input.analysisMode === 'deep'
        ? DEFAULT_PRIORITISATION_DEEP_MAX_TOKENS
        : DEFAULT_PRIORITISATION_ESSENTIAL_MAX_TOKENS;
    const requestStartedAt = new Date().toISOString();
    const startedAt = Date.now();
    console.info(
      JSON.stringify({
        requestId,
        phase: 'phase7_prioritisation',
        stage: 'requirement_prioritisation_start',
        provider: this.llmProvider.name,
        model: this.llmProvider.model,
        requestStartedAt,
        analysisMode: input.analysisMode,
        promptChars: prompt.systemInstruction.length + prompt.userContent.length,
        maxOutputTokens,
      }),
    );

    let llmResult;
    try {
      llmResult = await this.llmProvider.generateStructuredJson({
        requestId,
        systemInstruction: prompt.systemInstruction,
        userContent: prompt.userContent,
        jsonSchema: REQUIREMENT_PRIORITISATION_JSON_SCHEMA,
        temperature: 0.1,
        maxOutputTokens,
      });
    } catch (err) {
      console.warn(
        JSON.stringify({
          requestId,
          phase: 'phase7_prioritisation',
          stage: 'requirement_prioritisation_provider_error',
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

    const parsedJson = parseJsonSafely(llmResult.rawText);
    const validated = rawPrioritisationOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      console.warn(
        JSON.stringify({
          requestId,
          provider: llmResult.provider,
          model: llmResult.model,
          stage: 'requirement_prioritisation_validation',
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

    const normalized = normalizePrioritisationOutput(validated.data, input);

    return {
      runId: input.runId ?? null,
      sourceFingerprint: normalized.sourceFingerprint,
      verificationFingerprint: normalized.verificationFingerprint,
      refinementFingerprint: normalized.refinementFingerprint,
      assessments: normalized.assessments,
      dependencyGraph: normalized.dependencyGraph,
      implementationSequence: normalized.implementationSequence,
      blockedRequirements: normalized.blockedRequirements,
      independentRequirements: normalized.independentRequirements,
      summary: normalized.summary,
      warnings: normalized.warnings,
      meta: {
        analysisMode: input.analysisMode,
        provider: llmResult.provider,
        model: llmResult.model,
        promptVersion: REQUIREMENT_PRIORITISATION_PROMPT_VERSION,
        generatedAt: new Date().toISOString(),
        weightsUsed: { ...PRIORITY_WEIGHTS },
        invalidIdsRemoved: normalized.invalidIdsRemoved,
        duplicatesRemoved: normalized.duplicatesRemoved,
      },
      isStale: false,
    };
  }
}
