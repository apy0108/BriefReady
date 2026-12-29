import type { APIResponse } from './api.js';
import type { VerificationAuditReport } from './evidence-verification.js';
import type { StructuredProjectBrief } from './project-brief.js';
import type { ProjectDeliveryReport } from './project-delivery.js';
import type { AnalysisMode, ProjectUnderstandingData } from './project-understanding.js';
import type { RequirementDiscoveryData } from './requirement-discovery.js';
import type { RequirementPrioritisationReport } from './requirement-prioritisation.js';
import type { RequirementRefinementReport } from './requirement-refinement.js';

export const PIPELINE_PHASE_ORDER = [
  'phase3_understanding',
  'phase4_discovery',
  'phase5_verification',
  'phase6_refinement',
  'phase7_prioritisation',
  'phase8_brief',
  'phase9_delivery',
] as const;

export type PipelinePhaseId = (typeof PIPELINE_PHASE_ORDER)[number];

export type PipelinePhaseStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'retry_scheduled'
  | 'needs_review';

export type PipelineJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'partial';

export interface PipelinePhaseState {
  phase: PipelinePhaseId;
  label: string;
  status: PipelinePhaseStatus;
  attempts: number;
  maxAttempts: number;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  retryScheduledFor: string | null;
}

export interface PipelinePhaseResults {
  understanding: ProjectUnderstandingData | null;
  discovery: RequirementDiscoveryData | null;
  verification: VerificationAuditReport | null;
  refinement: RequirementRefinementReport | null;
  prioritisation: RequirementPrioritisationReport | null;
  brief: StructuredProjectBrief | null;
  delivery: ProjectDeliveryReport | null;
}

export interface PipelineJob {
  jobId: string;
  /** Active Cloudflare Workflow instance ID (defaults to jobId for initial runs). */
  workflowInstanceId?: string | null;
  sourceFingerprint: string;
  originalRequest: string;
  analysisMode: AnalysisMode;
  status: PipelineJobStatus;
  currentPhase: PipelinePhaseId | null;
  phases: PipelinePhaseState[];
  results: PipelinePhaseResults;
  failedPhase: PipelinePhaseId | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface StartPipelineJobRequest {
  originalRequest: string;
  analysisMode: AnalysisMode;
}

export interface ResumePipelineJobRequest {
  /** Must match the job's original sourceFingerprint; prevents reusing stale outputs. */
  expectedSourceFingerprint: string;
  fromPhase?: PipelinePhaseId;
}

export type StartPipelineJobResponse = APIResponse<PipelineJob>;
export type GetPipelineJobResponse = APIResponse<PipelineJob>;
export type ResumePipelineJobResponse = APIResponse<PipelineJob>;
