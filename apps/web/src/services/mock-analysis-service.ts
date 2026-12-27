import { validateProjectRequest } from '@/lib/validation';
import { resolveMockFixture } from '@/mocks';
import type { ProjectAnalysis } from '@/types/domain';
import type { AnalysisRequestInput, AnalysisService } from './analysis-service';

export interface MockAnalysisServiceOptions {
  delayMs?: number;
  shouldFail?: boolean;
  failureMessage?: string;
}

function wait(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Phase 2 mock analysis service implementing the same AnalysisService contract
 * that will be replaced by the live Cloudflare Workers + Gemini API client in Phases 3–10.
 */
export function createMockAnalysisService(
  options: MockAnalysisServiceOptions = {},
): AnalysisService {
  const delayMs = options.delayMs ?? 450;

  async function analyze(input: AnalysisRequestInput): Promise<ProjectAnalysis> {
    const validation = validateProjectRequest(input.rawRequest);
    if (!validation.valid) {
      throw new Error(validation.error ?? 'Invalid project request.');
    }

    await wait(delayMs);

    if (options.shouldFail) {
      throw new Error(
        options.failureMessage ?? 'Simulated demo analysis failure. Please try again.',
      );
    }

    const base = resolveMockFixture(input.rawRequest, input.mode);

    // Clone via structuredClone so downstream user edits never mutate shared fixture state.
    return {
      ...structuredClone(base),
      generatedAt: new Date().toISOString(),
    };
  }

  return {
    analyze,
  };
}

export const mockAnalysisService = createMockAnalysisService();
