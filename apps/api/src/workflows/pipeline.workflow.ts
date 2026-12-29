import {
  PIPELINE_PHASE_ORDER,
  type PipelineJob,
  type PipelinePhaseId,
} from '@briefready/shared-types';
import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from 'cloudflare:workers';
import type { AppBindings, PipelineWorkflowParams } from '../config/env.js';
import { createLLMProvider } from '../providers/llm/llm-provider.factory.js';
import { LLMProviderError } from '../providers/llm/llm-provider.interface.js';
import { D1PipelineJobStore } from '../services/pipeline/pipeline-job-store.js';
import {
  formatPhaseErrorMessage,
  isTransientPipelineError,
  PipelineOrchestratorService,
} from '../services/pipeline/pipeline-orchestrator.service.js';

const STEP_RETRY_CONFIG = {
  retries: {
    limit: 1, // 1 initial attempt + 1 retry max for fast transient errors (429/503/502/network)
    delay: '5 seconds' as const,
    backoff: 'exponential' as const,
  },
};

/**
 * Durable Cloudflare Workflow executing BriefReady Phases 3–9 independently.
 * - Eliminates the 30-second executionCtx.waitUntil() limit completely.
 * - Each phase runs in its own memoized, retryable step.do() boundary.
 * - Permanent errors throw NonRetryableError so retries never waste API quota.
 * - Every phase result is persisted to D1 immediately so refreshes and polling
 *   survive Worker isolate restarts and browser reloads.
 */
export class BriefReadyPipelineWorkflow extends WorkflowEntrypoint<
  AppBindings,
  PipelineWorkflowParams
> {
  override async run(
    event: Readonly<WorkflowEvent<PipelineWorkflowParams>>,
    step: WorkflowStep,
  ): Promise<{ jobId: string; status: PipelineJob['status'] }> {
    const { jobId, startIndex, requestId } = event.payload;

    if (!this.env.PIPELINE_DB) {
      throw new Error('PIPELINE_DB binding is required for BriefReadyPipelineWorkflow.');
    }

    const store = new D1PipelineJobStore(this.env.PIPELINE_DB);
    const fastProvider = createLLMProvider(this.env, 'fast');
    const deepProvider = createLLMProvider(this.env, 'deep');
    const orchestrator = new PipelineOrchestratorService({
      store,
      fastProvider,
      deepProvider,
    });

    const loaded = await step.do('load-job', async () => {
      const job = await store.get(jobId);
      if (!job) {
        throw new Error(`Pipeline job ${jobId} not found in D1.`);
      }
      job.status = 'running';
      job.updatedAt = new Date().toISOString();
      await store.save(job);
      return job;
    });

    let currentJob: PipelineJob = loaded;

    for (let i = startIndex; i < PIPELINE_PHASE_ORDER.length; i += 1) {
      const phaseId: PipelinePhaseId = PIPELINE_PHASE_ORDER[i]!;
      const phaseState = currentJob.phases[i]!;

      // Skip already-completed phases on workflow replay/resume (idempotent!).
      if (phaseState.status === 'completed' || phaseState.status === 'needs_review') {
        continue;
      }

      try {
        const updatedJob = await step.do(phaseId, STEP_RETRY_CONFIG, async () => {
          const snapshot = (await store.get(jobId)) ?? currentJob;
          const ps = snapshot.phases[i]!;
          const startedMs = Date.now();
          ps.status = 'running';
          ps.attempts += 1;
          ps.startedAt = ps.startedAt ?? new Date(startedMs).toISOString();
          ps.errorCode = null;
          ps.errorMessage = null;
          ps.retryScheduledFor = null;
          snapshot.currentPhase = phaseId;
          snapshot.updatedAt = new Date().toISOString();
          await store.save(snapshot);

          try {
            const needsReview = await orchestrator.runSinglePhase(
              snapshot,
              phaseId,
              `${requestId}-${phaseId}-a${ps.attempts}`,
            );
            ps.status = needsReview ? 'needs_review' : 'completed';
            ps.completedAt = new Date().toISOString();
            ps.durationMs = Date.now() - startedMs;
            snapshot.updatedAt = ps.completedAt;
            await store.save(snapshot);
            return snapshot;
          } catch (err) {
            const code = err instanceof LLMProviderError ? err.code : 'PIPELINE_PHASE_ERROR';
            const rawMessage =
              err instanceof Error ? err.message : 'Unexpected error in workflow step.';
            const message = formatPhaseErrorMessage(code, rawMessage);
            const transient = isTransientPipelineError(code);
            ps.errorCode = code;
            ps.errorMessage = message;
            ps.durationMs = Date.now() - startedMs;
            ps.status = transient && ps.attempts < ps.maxAttempts ? 'retry_scheduled' : 'failed';
            snapshot.updatedAt = new Date().toISOString();
            await store.save(snapshot);

            if (!transient) {
              const nonRetryable = new Error(message);
              nonRetryable.name = 'NonRetryableError';
              throw nonRetryable;
            }
            throw err;
          }
        });

        currentJob = updatedJob;
      } catch (err) {
        // Persist partial/failed state cleanly so earlier completed phases stay accessible
        const latest = (await store.get(jobId)) ?? currentJob;
        const ps = latest.phases[i]!;
        ps.status = 'failed';
        if (!ps.errorMessage && err instanceof Error) {
          ps.errorMessage = formatPhaseErrorMessage(
            ps.errorCode ?? 'PIPELINE_PHASE_ERROR',
            err.message,
          );
        }
        ps.completedAt = new Date().toISOString();
        const hasAnyCompleted = latest.phases.some(
          (p) => p.status === 'completed' || p.status === 'needs_review',
        );
        latest.status = hasAnyCompleted ? 'partial' : 'failed';
        latest.failedPhase = phaseId;
        latest.currentPhase = null;
        latest.updatedAt = ps.completedAt;
        await store.save(latest);
        return { jobId, status: latest.status };
      }
    }

    currentJob.status = 'completed';
    currentJob.currentPhase = null;
    currentJob.failedPhase = null;
    currentJob.completedAt = new Date().toISOString();
    currentJob.updatedAt = currentJob.completedAt;
    await store.save(currentJob);

    return { jobId, status: 'completed' };
  }
}
