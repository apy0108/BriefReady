import { rawProjectBriefOutputSchema } from '@briefready/schemas';
import type {
  GenerateProjectBriefRequest,
  StructuredProjectBrief,
} from '@briefready/shared-types';
import { type LLMProvider, LLMProviderError } from '../../providers/llm/llm-provider.interface.js';
import { normalizeProjectBriefOutput } from './project-brief.normalizer.js';
import {
  buildProjectBriefPrompt,
  PROJECT_BRIEF_JSON_SCHEMA,
  PROJECT_BRIEF_PROMPT_VERSION,
} from './project-brief.prompt.js';
import {
  DEFAULT_PROJECT_BRIEF_DEEP_MAX_TOKENS,
  DEFAULT_PROJECT_BRIEF_ESSENTIAL_MAX_TOKENS,
} from './project-brief.types.js';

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

export class ProjectBriefService {
  constructor(private readonly llmProvider: LLMProvider) {}

  async generate(
    input: GenerateProjectBriefRequest,
    options?: { requestId?: string },
  ): Promise<StructuredProjectBrief> {
    const requestId = options?.requestId ?? 'unknown';
    const prompt = buildProjectBriefPrompt(input);
    const maxOutputTokens =
      input.analysisMode === 'deep'
        ? DEFAULT_PROJECT_BRIEF_DEEP_MAX_TOKENS
        : DEFAULT_PROJECT_BRIEF_ESSENTIAL_MAX_TOKENS;
    const requestStartedAt = new Date().toISOString();
    const startedAt = Date.now();
    console.info(
      JSON.stringify({
        requestId,
        phase: 'phase8_brief',
        stage: 'project_brief_start',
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
        jsonSchema: PROJECT_BRIEF_JSON_SCHEMA,
        temperature: 0.2,
        maxOutputTokens,
      });
    } catch (err) {
      console.warn(
        JSON.stringify({
          requestId,
          phase: 'phase8_brief',
          stage: 'project_brief_provider_error',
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
    const validated = rawProjectBriefOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      console.warn(
        JSON.stringify({
          requestId,
          provider: llmResult.provider,
          model: llmResult.model,
          stage: 'project_brief_validation',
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

    const normalized = normalizeProjectBriefOutput(validated.data, input);

    return {
      briefId: normalized.briefId,
      runId: input.runId ?? null,
      sourceFingerprint: normalized.sourceFingerprint,
      contextFingerprint: normalized.contextFingerprint,
      discoveryFingerprint: normalized.discoveryFingerprint,
      verificationFingerprint: normalized.verificationFingerprint,
      refinementFingerprint: normalized.refinementFingerprint,
      prioritisationFingerprint: normalized.prioritisationFingerprint,
      overview: normalized.overview,
      executiveSummary: normalized.executiveSummary,
      businessObjectives: normalized.businessObjectives,
      scope: normalized.scope,
      functionalRequirements: normalized.functionalRequirements,
      nonFunctionalRequirements: normalized.nonFunctionalRequirements,
      usersAndStakeholders: normalized.usersAndStakeholders,
      userWorkflows: normalized.userWorkflows,
      technicalConsiderations: normalized.technicalConsiderations,
      dependenciesAndConstraints: normalized.dependenciesAndConstraints,
      implementationPlan: normalized.implementationPlan,
      assumptionsAndDecisions: normalized.assumptionsAndDecisions,
      risksAndMitigations: normalized.risksAndMitigations,
      acceptanceCriteria: normalized.acceptanceCriteria,
      summary: normalized.summary,
      warnings: normalized.warnings,
      meta: {
        analysisMode: input.analysisMode,
        provider: llmResult.provider,
        model: llmResult.model,
        promptVersion: PROJECT_BRIEF_PROMPT_VERSION,
        generatedAt: new Date().toISOString(),
        invalidReferencesRemoved: normalized.invalidReferencesRemoved,
        duplicatesRemoved: normalized.duplicatesRemoved,
      },
      isStale: false,
      staleReasons: [],
    };
  }
}
