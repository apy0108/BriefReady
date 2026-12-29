import { rawProjectDeliveryOutputSchema } from '@briefready/schemas';
import type {
  GenerateProjectDeliveryRequest,
  ProjectDeliveryReport,
} from '@briefready/shared-types';
import { type LLMProvider, LLMProviderError } from '../../providers/llm/llm-provider.interface.js';
import { normalizeProjectDeliveryOutput } from './project-delivery.normalizer.js';
import {
  buildProjectDeliveryPrompt,
  PROJECT_DELIVERY_JSON_SCHEMA,
  PROJECT_DELIVERY_PROMPT_VERSION,
} from './project-delivery.prompt.js';
import {
  DEFAULT_PROJECT_DELIVERY_DEEP_MAX_TOKENS,
  DEFAULT_PROJECT_DELIVERY_ESSENTIAL_MAX_TOKENS,
} from './project-delivery.types.js';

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

export class ProjectDeliveryService {
  constructor(private readonly llmProvider: LLMProvider) {}

  async generate(
    input: GenerateProjectDeliveryRequest,
    options?: { requestId?: string },
  ): Promise<ProjectDeliveryReport> {
    const requestId = options?.requestId ?? 'unknown';
    const prompt = buildProjectDeliveryPrompt(input);
    const maxOutputTokens =
      input.analysisMode === 'deep'
        ? DEFAULT_PROJECT_DELIVERY_DEEP_MAX_TOKENS
        : DEFAULT_PROJECT_DELIVERY_ESSENTIAL_MAX_TOKENS;
    const requestStartedAt = new Date().toISOString();
    const startedAt = Date.now();
    console.info(
      JSON.stringify({
        requestId,
        phase: 'phase9_delivery',
        stage: 'project_delivery_start',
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
        jsonSchema: PROJECT_DELIVERY_JSON_SCHEMA,
        temperature: 0.15,
        maxOutputTokens,
      });
    } catch (err) {
      console.warn(
        JSON.stringify({
          requestId,
          phase: 'phase9_delivery',
          stage: 'project_delivery_provider_error',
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
    const validated = rawProjectDeliveryOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      console.warn(
        JSON.stringify({
          requestId,
          provider: llmResult.provider,
          model: llmResult.model,
          stage: 'project_delivery_validation',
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

    const normalized = normalizeProjectDeliveryOutput(validated.data, input);

    return {
      deliveryId: normalized.deliveryId,
      runId: input.runId ?? null,
      sourceFingerprint: normalized.sourceFingerprint,
      contextFingerprint: normalized.contextFingerprint,
      discoveryFingerprint: normalized.discoveryFingerprint,
      verificationFingerprint: normalized.verificationFingerprint,
      refinementFingerprint: normalized.refinementFingerprint,
      prioritisationFingerprint: normalized.prioritisationFingerprint,
      briefFingerprint: normalized.briefFingerprint,
      deliverables: normalized.deliverables,
      duplicateDeliverables: normalized.duplicateDeliverables,
      questions: normalized.questions,
      duplicateQuestions: normalized.duplicateQuestions,
      definitionOfDone: normalized.definitionOfDone,
      traceability: normalized.traceability,
      summary: normalized.summary,
      warnings: normalized.warnings,
      meta: {
        analysisMode: input.analysisMode,
        provider: llmResult.provider,
        model: llmResult.model,
        promptVersion: PROJECT_DELIVERY_PROMPT_VERSION,
        generatedAt: new Date().toISOString(),
        invalidReferencesRemoved: normalized.invalidReferencesRemoved,
        duplicatesFlagged: normalized.duplicatesFlagged,
      },
      isStale: false,
      staleReasons: [],
      affectedGroups: [],
    };
  }
}
