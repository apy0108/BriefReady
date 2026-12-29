import {
  PIPELINE_PHASE_ORDER,
  type AnalysisMode,
  type PipelineJob,
  type PipelinePhaseId,
  type PipelinePhaseState,
} from '@briefready/shared-types';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import { type LLMProvider, LLMProviderError } from '../../providers/llm/llm-provider.interface.js';
import { EvidenceVerificationService } from '../evidence-verification/evidence-verification.service.js';
import { ProjectBriefService } from '../project-brief/project-brief.service.js';
import { ProjectDeliveryService } from '../project-delivery/project-delivery.service.js';
import { ProjectUnderstandingService } from '../project-understanding/project-understanding.service.js';
import { RequirementDiscoveryService } from '../requirement-discovery/requirement-discovery.service.js';
import { RequirementPrioritisationService } from '../requirement-prioritisation/requirement-prioritisation.service.js';
import { RequirementRefinementService } from '../requirement-refinement/requirement-refinement.service.js';
import {
  defaultPipelineJobStore,
  type PipelineJobStore,
  STALE_ACTIVE_JOB_MS,
} from './pipeline-job-store.js';

const PHASE_LABELS: Record<PipelinePhaseId, string> = {
  phase3_understanding: 'Project Understanding',
  phase4_discovery: 'Requirement Discovery',
  phase5_verification: 'Evidence Verification',
  phase6_refinement: 'Requirement Refinement',
  phase7_prioritisation: 'Prioritisation & Dependencies',
  phase8_brief: 'Structured Project Brief',
  phase9_delivery: 'Deliverables, Questions & DoD',
};

/**
 * Only fast, genuinely transient provider errors are retried automatically.
 * Application-level `LLM_TIMEOUT` (already waited up to 120s) is intentionally excluded
 * so a slow response fails fast with completed earlier phases preserved rather than
 * burning 6 minutes and 3x daily quota in back-to-back retry loops.
 */
const TRANSIENT_ERROR_CODES = new Set<string>([
  'LLM_RATE_LIMITED',
  'LLM_UNAVAILABLE',
  'LLM_BAD_GATEWAY',
  'LLM_UPSTREAM_TIMEOUT',
  'LLM_NETWORK_ERROR',
]);

export const PIPELINE_STEP_ABANDONED_CODE = 'PIPELINE_STEP_ABANDONED';

const TERMINAL_WORKFLOW_STATUSES = new Set<string>([
  'errored',
  'terminated',
  'complete',
  'missing',
]);

export type WorkflowExecutionStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'errored'
  | 'terminated'
  | 'complete'
  | 'waiting'
  | 'waitingForPause'
  | 'unknown'
  | 'missing';

export function formatPhaseErrorMessage(code: string, fallback: string): string {
  if (code === 'LLM_TIMEOUT') {
    return 'This phase timed out after waiting for the AI model (120s limit). Earlier completed phases remain intact — click Resume to retry manually.';
  }
  if (code === PIPELINE_STEP_ABANDONED_CODE) {
    return fallback;
  }
  return fallback;
}

export function isPipelineJobStale(job: PipelineJob, nowMs = Date.now()): boolean {
  if (job.status !== 'pending' && job.status !== 'running') return false;
  const updatedMs = Date.parse(job.updatedAt);
  if (!Number.isFinite(updatedMs)) return true;
  return nowMs - updatedMs >= STALE_ACTIVE_JOB_MS;
}

/**
 * Reconciles a pending/running job whose underlying Cloudflare Workflow has stopped
 * or exceeded the 15-minute inactivity safeguard without updating D1.
 * Preserves all previously completed phase outputs so the user can resume cleanly.
 */
export async function reconcileAbandonedPipelineJob(
  job: PipelineJob,
  store: PipelineJobStore,
  options?: {
    workflowStatus?: WorkflowExecutionStatus | null;
    nowMs?: number;
  },
): Promise<{ job: PipelineJob; reconciled: boolean }> {
  if (job.status !== 'pending' && job.status !== 'running') {
    return { job, reconciled: false };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const wfStatus = options?.workflowStatus ?? null;
  const workflowStopped = wfStatus !== null && TERMINAL_WORKFLOW_STATUSES.has(wfStatus);
  const staleByTime = isPipelineJobStale(job, nowMs);

  if (!workflowStopped && !staleByTime) {
    return { job, reconciled: false };
  }

  const targetPhase: PipelinePhaseId =
    job.currentPhase ??
    job.phases.find((p) => p.status === 'running' || p.status === 'retry_scheduled')?.phase ??
    job.phases.find((p) => p.status === 'pending')?.phase ??
    PIPELINE_PHASE_ORDER[0];

  const targetState = job.phases.find((p) => p.phase === targetPhase);
  const nowIso = new Date(nowMs).toISOString();
  const message = workflowStopped
    ? `The background workflow stopped (status: ${wfStatus}) before this phase recorded completion. Earlier completed phases remain intact — click Resume to continue from this phase.`
    : 'This phase stopped reporting progress and exceeded the 15-minute inactivity safeguard. Earlier completed phases remain intact — click Resume to continue from this phase.';

  if (targetState) {
    targetState.status = 'failed';
    targetState.errorCode = PIPELINE_STEP_ABANDONED_CODE;
    targetState.errorMessage = message;
    targetState.completedAt = nowIso;
    targetState.retryScheduledFor = null;
    if (targetState.startedAt) {
      const startedMs = Date.parse(targetState.startedAt);
      if (Number.isFinite(startedMs) && nowMs >= startedMs) {
        targetState.durationMs = nowMs - startedMs;
      }
    }
  }

  const hasAnyCompleted = job.phases.some(
    (p) => p.status === 'completed' || p.status === 'needs_review',
  );
  job.status = hasAnyCompleted ? 'partial' : 'failed';
  job.failedPhase = targetPhase;
  job.currentPhase = null;
  job.updatedAt = nowIso;
  await store.save(job);
  return { job, reconciled: true };
}

export function isTransientPipelineError(code: string): boolean {
  return TRANSIENT_ERROR_CODES.has(code);
}

export const DEFAULT_MAX_PHASE_ATTEMPTS = 2; // 1 initial attempt + 1 controlled retry for fast transient errors
const DEFAULT_BASE_RETRY_DELAY_MS = 5_000;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeInitialPhases(maxAttempts: number): PipelinePhaseState[] {
  return PIPELINE_PHASE_ORDER.map((phase) => ({
    phase,
    label: PHASE_LABELS[phase],
    status: 'pending',
    attempts: 0,
    maxAttempts: phase === 'phase5_verification' ? 1 : maxAttempts,
    startedAt: null,
    completedAt: null,
    durationMs: null,
    errorCode: null,
    errorMessage: null,
    retryScheduledFor: null,
  }));
}

export class PipelineConflictError extends Error {
  readonly code: string;
  readonly statusCode: 409;
  readonly activeJobId?: string;

  constructor(message: string, code: string, activeJobId?: string) {
    super(message);
    this.name = 'PipelineConflictError';
    this.code = code;
    this.statusCode = 409;
    this.activeJobId = activeJobId;
  }
}

export interface PipelineOrchestratorOptions {
  store?: PipelineJobStore;
  fastProvider: LLMProvider;
  deepProvider: LLMProvider;
  maxAttemptsPerPhase?: number;
  baseRetryDelayMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
}

export class PipelineOrchestratorService {
  private readonly store: PipelineJobStore;
  private readonly fastProvider: LLMProvider;
  private readonly deepProvider: LLMProvider;
  private readonly maxAttemptsPerPhase: number;
  private readonly baseRetryDelayMs: number;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(options: PipelineOrchestratorOptions) {
    this.store = options.store ?? defaultPipelineJobStore;
    this.fastProvider = options.fastProvider;
    this.deepProvider = options.deepProvider;
    this.maxAttemptsPerPhase = Math.max(1, options.maxAttemptsPerPhase ?? DEFAULT_MAX_PHASE_ATTEMPTS);
    this.baseRetryDelayMs = Math.max(0, options.baseRetryDelayMs ?? DEFAULT_BASE_RETRY_DELAY_MS);
    this.sleepFn = options.sleepFn ?? defaultSleep;
  }

  async getJob(jobId: string): Promise<PipelineJob | null> {
    return this.store.get(jobId);
  }

  async createJob(originalRequest: string, analysisMode: AnalysisMode): Promise<PipelineJob> {
    const trimmed = originalRequest.trim().replace(/\r\n/g, '\n');
    const sourceFingerprint = computeSourceFingerprint(trimmed);
    const dedupeKey = `${sourceFingerprint}:${analysisMode}`;
    const active = await this.store.findActiveByKey(dedupeKey);
    if (active) {
      throw new PipelineConflictError(
        'An analysis job for this exact request and mode is already running.',
        'DUPLICATE_PIPELINE_JOB',
        active.jobId,
      );
    }

    const now = new Date().toISOString();
    const job: PipelineJob = {
      jobId: `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sourceFingerprint,
      originalRequest: trimmed,
      analysisMode,
      status: 'pending',
      currentPhase: null,
      phases: makeInitialPhases(this.maxAttemptsPerPhase),
      results: {
        understanding: null,
        discovery: null,
        verification: null,
        refinement: null,
        prioritisation: null,
        brief: null,
        delivery: null,
      },
      failedPhase: null,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };

    await this.store.save(job);
    return job;
  }

  async prepareResume(
    jobId: string,
    expectedSourceFingerprint: string,
    requestedFromPhase?: PipelinePhaseId,
    options?: {
      workflowStatus?: WorkflowExecutionStatus | null;
      nowMs?: number;
    },
  ): Promise<{ job: PipelineJob; startIndex: number }> {
    let job = await this.store.get(jobId);
    if (!job) {
      throw new Error('JOB_NOT_FOUND');
    }
    if (job.sourceFingerprint !== expectedSourceFingerprint) {
      throw new PipelineConflictError(
        'Upstream project request changed since this job started. Start a new analysis instead of reusing stale results.',
        'STALE_PIPELINE_JOB',
      );
    }

    // Reconcile stale or stopped workflows before rejecting as already running.
    if (job.status === 'running' || job.status === 'pending') {
      const reconciled = await reconcileAbandonedPipelineJob(job, this.store, options);
      job = reconciled.job;
    }

    if (job.status === 'running' || job.status === 'pending') {
      throw new PipelineConflictError(
        'This analysis job is already running.',
        'JOB_ALREADY_RUNNING',
        job.jobId,
      );
    }

    const targetPhase = requestedFromPhase ?? job.failedPhase ?? 'phase3_understanding';
    const startIndex = PIPELINE_PHASE_ORDER.indexOf(targetPhase);
    if (startIndex < 0) {
      throw new PipelineConflictError('Invalid resume phase requested.', 'INVALID_RESUME_PHASE');
    }

    // Verify prerequisite outputs exist before resuming — never fabricate skipped phases!
    const requiredChecks: Array<[number, boolean, string]> = [
      [1, Boolean(job.results.understanding), 'Phase 3 Project Understanding'],
      [2, Boolean(job.results.discovery), 'Phase 4 Requirement Discovery'],
      [3, Boolean(job.results.verification), 'Phase 5 Evidence Verification'],
      [4, Boolean(job.results.refinement), 'Phase 6 Requirement Refinement'],
      [5, Boolean(job.results.prioritisation), 'Phase 7 Prioritisation'],
      [6, Boolean(job.results.brief), 'Phase 8 Project Brief'],
    ];
    for (const [minIdx, exists, label] of requiredChecks) {
      if (startIndex >= minIdx && !exists) {
        throw new PipelineConflictError(
          `Cannot resume from ${PHASE_LABELS[targetPhase]} because ${label} has not completed.`,
          'MISSING_PREREQUISITE_PHASE',
        );
      }
    }

    // Reset target phase and downstream phases while preserving ALL completed earlier outputs!
    for (let i = startIndex; i < job.phases.length; i += 1) {
      const p = job.phases[i]!;
      p.status = 'pending';
      p.attempts = 0;
      p.maxAttempts = p.phase === 'phase5_verification' ? 1 : this.maxAttemptsPerPhase;
      p.startedAt = null;
      p.completedAt = null;
      p.durationMs = null;
      p.errorCode = null;
      p.errorMessage = null;
      p.retryScheduledFor = null;
    }

    if (startIndex <= 0) job.results.understanding = null;
    if (startIndex <= 1) job.results.discovery = null;
    if (startIndex <= 2) job.results.verification = null;
    if (startIndex <= 3) job.results.refinement = null;
    if (startIndex <= 4) job.results.prioritisation = null;
    if (startIndex <= 5) job.results.brief = null;
    if (startIndex <= 6) job.results.delivery = null;

    job.status = 'running';
    job.failedPhase = null;
    job.completedAt = null;
    job.updatedAt = new Date().toISOString();
    await this.store.save(job);
    return { job, startIndex };
  }

  async executeFrom(jobId: string, startIndex = 0, requestId = jobId): Promise<PipelineJob> {
    const job = await this.store.get(jobId);
    if (!job) {
      throw new Error('JOB_NOT_FOUND');
    }

    job.status = 'running';
    job.updatedAt = new Date().toISOString();
    await this.store.save(job);

    for (let i = startIndex; i < PIPELINE_PHASE_ORDER.length; i += 1) {
      const phaseId = PIPELINE_PHASE_ORDER[i]!;
      const phaseState = job.phases[i]!;
      // Idempotency: never regenerate an already-completed phase!
      if (phaseState.status === 'completed' || phaseState.status === 'needs_review') {
        continue;
      }
      job.currentPhase = phaseId;

      const succeeded = await this.executePhaseWithRetry(job, phaseState, requestId);
      if (!succeeded) {
        const hasAnyCompleted = job.phases.some(
          (p) => p.status === 'completed' || p.status === 'needs_review',
        );
        job.status = hasAnyCompleted ? 'partial' : 'failed';
        job.failedPhase = phaseId;
        job.currentPhase = null;
        job.updatedAt = new Date().toISOString();
        await this.store.save(job);
        return job;
      }
    }

    job.status = 'completed';
    job.currentPhase = null;
    job.failedPhase = null;
    job.completedAt = new Date().toISOString();
    job.updatedAt = job.completedAt;
    await this.store.save(job);
    return job;
  }

  private async executePhaseWithRetry(
    job: PipelineJob,
    phaseState: PipelinePhaseState,
    requestId: string,
  ): Promise<boolean> {
    const maxAttempts = phaseState.maxAttempts;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const attemptStartMs = Date.now();
      phaseState.attempts = attempt;
      phaseState.status = 'running';
      phaseState.startedAt = phaseState.startedAt ?? new Date(attemptStartMs).toISOString();
      phaseState.errorCode = null;
      phaseState.errorMessage = null;
      phaseState.retryScheduledFor = null;
      job.updatedAt = new Date().toISOString();
      await this.store.save(job);

      try {
        const needsReview = await this.runSinglePhase(
          job,
          phaseState.phase,
          `${requestId}-${phaseState.phase}-a${attempt}`,
        );
        phaseState.status = needsReview ? 'needs_review' : 'completed';
        phaseState.completedAt = new Date().toISOString();
        phaseState.durationMs = Date.now() - attemptStartMs;
        job.updatedAt = phaseState.completedAt;
        await this.store.save(job);
        return true;
      } catch (err) {
        const errorCode = err instanceof LLMProviderError ? err.code : 'PIPELINE_PHASE_ERROR';
        const rawMessage =
          err instanceof Error ? err.message : 'An unexpected error occurred in this phase.';
        const errorMessage = formatPhaseErrorMessage(errorCode, rawMessage);
        const canRetry = isTransientPipelineError(errorCode) && attempt < maxAttempts;

        phaseState.errorCode = errorCode;
        phaseState.errorMessage = errorMessage;
        phaseState.durationMs = Date.now() - attemptStartMs;

        if (canRetry) {
          const delayMs = this.baseRetryDelayMs * Math.pow(2, attempt - 1);
          phaseState.status = 'retry_scheduled';
          phaseState.retryScheduledFor = new Date(Date.now() + delayMs).toISOString();
          job.updatedAt = new Date().toISOString();
          await this.store.save(job);

          console.warn(
            JSON.stringify({
              requestId,
              jobId: job.jobId,
              phase: phaseState.phase,
              attempt,
              maxAttempts,
              errorCategory: errorCode,
              retryDelayMs: delayMs,
              stage: 'pipeline_retry_scheduled',
            }),
          );

          await this.sleepFn(delayMs);
          continue;
        }

        phaseState.status = 'failed';
        phaseState.completedAt = new Date().toISOString();
        phaseState.retryScheduledFor = null;
        job.updatedAt = phaseState.completedAt;
        await this.store.save(job);
        return false;
      }
    }

    return false;
  }

  /**
   * Public step runner shared by both BriefReadyPipelineWorkflow (Cloudflare Workflows)
   * and local/unit-test orchestrator execution — single source of truth.
   */
  async runSinglePhase(
    job: PipelineJob,
    phase: PipelinePhaseId,
    phaseRequestId: string,
  ): Promise<boolean> {
    switch (phase) {
      case 'phase3_understanding': {
        const service = new ProjectUnderstandingService(this.fastProvider);
        job.results.understanding = await service.understand(job.originalRequest, job.analysisMode, {
          requestId: phaseRequestId,
        });
        return false;
      }
      case 'phase4_discovery': {
        const understanding = job.results.understanding;
        if (!understanding) throw new Error('Missing Phase 3 output.');
        const service = new RequirementDiscoveryService(this.deepProvider);
        job.results.discovery = await service.discover(
          job.originalRequest,
          understanding.projectContext,
          job.analysisMode,
          { requestId: phaseRequestId },
        );
        return false;
      }
      case 'phase5_verification': {
        const understanding = job.results.understanding;
        const discovery = job.results.discovery;
        if (!understanding || !discovery) throw new Error('Missing Phase 3 or 4 output.');
        const service = new EvidenceVerificationService();
        const report = service.verify({
          originalRequest: job.originalRequest,
          projectContext: understanding.projectContext,
          discoveryData: discovery,
          runId: job.jobId,
        });
        job.results.verification = report;
        return report.summary.overallStatus === 'INVALID' || report.summary.needsReview > 0;
      }
      case 'phase6_refinement': {
        const { understanding, discovery, verification } = job.results;
        if (!understanding || !discovery || !verification) {
          throw new Error('Missing Phase 3, 4, or 5 output.');
        }
        const service = new RequirementRefinementService(this.deepProvider);
        job.results.refinement = await service.refine(
          {
            originalRequest: job.originalRequest,
            projectContext: understanding.projectContext,
            discoveryData: discovery,
            verificationReport: verification,
            analysisMode: job.analysisMode,
            runId: job.jobId,
          },
          { requestId: phaseRequestId },
        );
        return false;
      }
      case 'phase7_prioritisation': {
        const { understanding, discovery, verification, refinement } = job.results;
        if (!understanding || !discovery || !verification || !refinement) {
          throw new Error('Missing Phase 3–6 output.');
        }
        const service = new RequirementPrioritisationService(this.deepProvider);
        job.results.prioritisation = await service.prioritise(
          {
            originalRequest: job.originalRequest,
            projectContext: understanding.projectContext,
            discoveryData: discovery,
            verificationReport: verification,
            refinementReport: refinement,
            analysisMode: job.analysisMode,
            runId: job.jobId,
          },
          { requestId: phaseRequestId },
        );
        return false;
      }
      case 'phase8_brief': {
        const { understanding, discovery, verification, refinement, prioritisation } = job.results;
        if (!understanding || !discovery || !verification || !refinement || !prioritisation) {
          throw new Error('Missing Phase 3–7 output.');
        }
        const service = new ProjectBriefService(this.deepProvider);
        job.results.brief = await service.generate(
          {
            originalRequest: job.originalRequest,
            projectContext: understanding.projectContext,
            discoveryData: discovery,
            verificationReport: verification,
            refinementReport: refinement,
            prioritisationReport: prioritisation,
            analysisMode: job.analysisMode,
            runId: job.jobId,
          },
          { requestId: phaseRequestId },
        );
        return false;
      }
      case 'phase9_delivery': {
        const { understanding, discovery, verification, refinement, prioritisation, brief } =
          job.results;
        if (
          !understanding ||
          !discovery ||
          !verification ||
          !refinement ||
          !prioritisation ||
          !brief
        ) {
          throw new Error('Missing Phase 3–8 output.');
        }
        const service = new ProjectDeliveryService(this.deepProvider);
        job.results.delivery = await service.generate(
          {
            originalRequest: job.originalRequest,
            projectContext: understanding.projectContext,
            discoveryData: discovery,
            verificationReport: verification,
            refinementReport: refinement,
            prioritisationReport: prioritisation,
            projectBrief: brief,
            analysisMode: job.analysisMode,
            runId: job.jobId,
          },
          { requestId: phaseRequestId },
        );
        return false;
      }
    }
  }
}
