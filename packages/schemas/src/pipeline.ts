import type {
  GetPipelineJobResponse,
  PipelineJob,
  PipelineJobStatus,
  PipelinePhaseId,
  PipelinePhaseResults,
  PipelinePhaseState,
  PipelinePhaseStatus,
  ResumePipelineJobRequest,
  ResumePipelineJobResponse,
  StartPipelineJobRequest,
  StartPipelineJobResponse,
} from '@briefready/shared-types';
import { z } from 'zod';
import { verificationAuditReportSchema } from './evidence-verification.js';
import { structuredProjectBriefSchema } from './project-brief.js';
import { projectDeliveryReportSchema } from './project-delivery.js';
import {
  analysisModeSchema,
  PROJECT_REQUEST_MAX_LENGTH,
  PROJECT_REQUEST_MIN_LENGTH,
  projectUnderstandingDataSchema,
} from './project-understanding.js';
import { requirementDiscoveryDataSchema } from './requirement-discovery.js';
import { requirementPrioritisationReportSchema } from './requirement-prioritisation.js';
import { requirementRefinementReportSchema } from './requirement-refinement.js';

export const pipelinePhaseIdSchema = z.enum([
  'phase3_understanding',
  'phase4_discovery',
  'phase5_verification',
  'phase6_refinement',
  'phase7_prioritisation',
  'phase8_brief',
  'phase9_delivery',
]) satisfies z.ZodType<PipelinePhaseId>;

export const pipelinePhaseStatusSchema = z.enum([
  'pending',
  'running',
  'completed',
  'failed',
  'retry_scheduled',
  'needs_review',
]) satisfies z.ZodType<PipelinePhaseStatus>;

export const pipelineJobStatusSchema = z.enum([
  'pending',
  'running',
  'completed',
  'failed',
  'partial',
]) satisfies z.ZodType<PipelineJobStatus>;

export const pipelinePhaseStateSchema = z.object({
  phase: pipelinePhaseIdSchema,
  label: z.string().min(1),
  status: pipelinePhaseStatusSchema,
  attempts: z.number().int().min(0),
  maxAttempts: z.number().int().min(1),
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  durationMs: z.number().int().min(0).nullable(),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  retryScheduledFor: z.string().nullable(),
}) satisfies z.ZodType<PipelinePhaseState>;

export const pipelinePhaseResultsSchema = z.object({
  understanding: projectUnderstandingDataSchema.nullable(),
  discovery: requirementDiscoveryDataSchema.nullable(),
  verification: verificationAuditReportSchema.nullable(),
  refinement: requirementRefinementReportSchema.nullable(),
  prioritisation: requirementPrioritisationReportSchema.nullable(),
  brief: structuredProjectBriefSchema.nullable(),
  delivery: projectDeliveryReportSchema.nullable(),
}) satisfies z.ZodType<PipelinePhaseResults>;

export const pipelineJobSchema = z.object({
  jobId: z.string().min(1),
  workflowInstanceId: z.string().min(1).nullable().optional(),
  sourceFingerprint: z.string().min(1),
  originalRequest: z.string().min(1),
  analysisMode: analysisModeSchema,
  status: pipelineJobStatusSchema,
  currentPhase: pipelinePhaseIdSchema.nullable(),
  phases: z.array(pipelinePhaseStateSchema),
  results: pipelinePhaseResultsSchema,
  failedPhase: pipelinePhaseIdSchema.nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  completedAt: z.string().nullable(),
}) satisfies z.ZodType<PipelineJob>;

export const startPipelineJobRequestSchema = z.object({
  originalRequest: z
    .string()
    .trim()
    .min(PROJECT_REQUEST_MIN_LENGTH, `Project request must be at least ${PROJECT_REQUEST_MIN_LENGTH} characters.`)
    .max(PROJECT_REQUEST_MAX_LENGTH),
  analysisMode: analysisModeSchema,
}) satisfies z.ZodType<StartPipelineJobRequest>;

export const resumePipelineJobRequestSchema = z.object({
  expectedSourceFingerprint: z.string().min(1),
  fromPhase: pipelinePhaseIdSchema.optional(),
}) satisfies z.ZodType<ResumePipelineJobRequest>;

export const startPipelineJobResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: pipelineJobSchema,
}) satisfies z.ZodType<StartPipelineJobResponse>;

export const getPipelineJobResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: pipelineJobSchema,
}) satisfies z.ZodType<GetPipelineJobResponse>;

export const resumePipelineJobResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: pipelineJobSchema,
}) satisfies z.ZodType<ResumePipelineJobResponse>;
