import { rawRefinementOutputSchema } from '@briefready/schemas';
import type {
  RefineRequirementsRequest,
  RequirementRefinementReport,
} from '@briefready/shared-types';
import { type LLMProvider, LLMProviderError } from '../../providers/llm/llm-provider.interface.js';
import { normalizeRefinementOutput } from './requirement-refinement.normalizer.js';
import {
  buildRequirementRefinementPrompt,
  REQUIREMENT_REFINEMENT_JSON_SCHEMA,
  REQUIREMENT_REFINEMENT_PROMPT_VERSION,
} from './requirement-refinement.prompt.js';

/**
 * Measured against live gemini-helium output on 9 portfolio requirements:
 * ~3,382 candidate tokens (17,412 chars) even with concise instructions.
 * Leaving generous headroom prevents MAX_TOKENS truncation on 12–20 requirements.
 */
export const DEFAULT_REFINEMENT_ESSENTIAL_MAX_TOKENS = 12_288;
export const DEFAULT_REFINEMENT_DEEP_MAX_TOKENS = 16_384;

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

export class RequirementRefinementService {
  constructor(private readonly llmProvider: LLMProvider) {}

  async refine(
    input: RefineRequirementsRequest,
    options?: { requestId?: string },
  ): Promise<RequirementRefinementReport> {
    const requestId = options?.requestId ?? 'unknown';
    const prompt = buildRequirementRefinementPrompt({
      originalRequest: input.originalRequest,
      projectContext: input.projectContext,
      discoveryData: input.discoveryData,
      verificationReport: input.verificationReport,
      analysisMode: input.analysisMode,
    });

    const maxOutputTokens =
      input.analysisMode === 'deep'
        ? DEFAULT_REFINEMENT_DEEP_MAX_TOKENS
        : DEFAULT_REFINEMENT_ESSENTIAL_MAX_TOKENS;
    const requestStartedAt = new Date().toISOString();
    const startedAt = Date.now();
    console.info(
      JSON.stringify({
        requestId,
        provider: this.llmProvider.name,
        model: this.llmProvider.model,
        stage: 'requirement_refinement_start',
        requestStartedAt,
        analysisMode: input.analysisMode,
        requirementCount: input.discoveryData.discoveredRequirements.length,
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
        jsonSchema: REQUIREMENT_REFINEMENT_JSON_SCHEMA,
        temperature: 0.1,
        maxOutputTokens,
      });
    } catch (err) {
      console.warn(
        JSON.stringify({
          requestId,
          provider: this.llmProvider.name,
          model: this.llmProvider.model,
          stage: 'requirement_refinement_provider_error',
          requestStartedAt,
          completedAt: new Date().toISOString(),
          errorCategory: err instanceof LLMProviderError ? err.code : 'UNKNOWN_ERROR',
          httpStatus: err instanceof LLMProviderError ? err.statusCode : null,
          durationMs: Date.now() - startedAt,
        }),
      );
      throw err;
    }

    const textLength = llmResult.rawText.length;
    const hasText = llmResult.rawText.trim().length > 0;
    let parsedJson: unknown;
    try {
      parsedJson = parseJsonSafely(llmResult.rawText);
    } catch (err) {
      console.warn(
        JSON.stringify({
          requestId,
          provider: llmResult.provider,
          model: llmResult.model,
          stage: 'requirement_refinement_parse',
          hasText,
          textLength,
          jsonValid: false,
          errorCategory: err instanceof LLMProviderError ? err.code : 'LLM_INVALID_JSON',
          durationMs: Date.now() - startedAt,
        }),
      );
      throw err;
    }

    const validated = rawRefinementOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      console.warn(
        JSON.stringify({
          requestId,
          provider: llmResult.provider,
          model: llmResult.model,
          stage: 'requirement_refinement_validation',
          hasText,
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

    console.info(
      JSON.stringify({
        requestId,
        provider: llmResult.provider,
        model: llmResult.model,
        stage: 'requirement_refinement',
        hasText,
        textLength,
        jsonValid: true,
        zodValid: true,
        durationMs: Date.now() - startedAt,
      }),
    );

    const normalized = normalizeRefinementOutput(
      validated.data,
      input.originalRequest,
      input.discoveryData,
      input.verificationReport,
    );

    return {
      runId: input.runId ?? null,
      sourceFingerprint: normalized.sourceFingerprint,
      verificationFingerprint: normalized.verificationFingerprint,
      refinedRequirements: normalized.refinedRequirements,
      duplicateCandidates: normalized.duplicateCandidates,
      conflicts: normalized.conflicts,
      summary: normalized.summary,
      warnings: normalized.warnings,
      meta: {
        analysisMode: input.analysisMode,
        provider: llmResult.provider,
        model: llmResult.model,
        promptVersion: REQUIREMENT_REFINEMENT_PROMPT_VERSION,
        refinedAt: new Date().toISOString(),
        invalidIdsRemoved: normalized.invalidIdsRemoved,
        deterministicDuplicatesAdded: normalized.deterministicDuplicatesAdded,
      },
      isStale: false,
    };
  }
}
