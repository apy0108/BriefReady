import type {
  ApprovalStatus,
  AtomicityStatus,
  DuplicateCandidate,
  DuplicateReviewAction,
  ProposedAcceptanceCriterion,
  QualityDashboardAverages,
  QualityDimensionScore,
  QualityIssue,
  RefinedRequirement,
  RefinementConflict,
  RefinementMeta,
  RefinementStatus,
  RefinementSummary,
  RefineRequirementsRequest,
  RefineRequirementsResponse,
  RequirementQualityAssessment,
  RequirementRefinementReport,
} from '@briefready/shared-types';
import { z } from 'zod';
import {
  evidenceVerificationStatusSchema,
  verificationAuditReportSchema,
} from './evidence-verification.js';
import {
  analysisModeSchema,
  PROJECT_REQUEST_MAX_LENGTH,
  projectContextSchema,
} from './project-understanding.js';
import {
  discoveryStatusSchema,
  requirementDiscoveryDataSchema,
  requirementTypeSchema,
} from './requirement-discovery.js';

export const refinementStatusSchema = z.enum([
  'unchanged',
  'refined',
  'needs_clarification',
  'needs_review',
  'proposed_decomposition',
  'potential_duplicate',
]) satisfies z.ZodType<RefinementStatus>;

export const atomicityStatusSchema = z.enum([
  'atomic',
  'compound',
  'decomposed_child',
  'not_assessable',
]) satisfies z.ZodType<AtomicityStatus>;

export const approvalStatusSchema = z.enum([
  'pending_review',
  'approved',
  'rejected',
  'needs_client_clarification',
]) satisfies z.ZodType<ApprovalStatus>;

export const duplicateReviewActionSchema = z.enum([
  'keep_separate',
  'merge_proposal',
  'not_duplicate',
  'needs_review',
]) satisfies z.ZodType<DuplicateReviewAction>;

export const qualityDimensionScoreSchema = z.object({
  score: z.union([
    z.literal(0),
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  explanation: z.string().min(1).max(300),
}) satisfies z.ZodType<QualityDimensionScore>;

export const requirementQualityAssessmentSchema = z.object({
  clarity: qualityDimensionScoreSchema,
  completeness: qualityDimensionScoreSchema,
  consistency: qualityDimensionScoreSchema,
  testability: qualityDimensionScoreSchema,
  feasibility: qualityDimensionScoreSchema,
  traceability: qualityDimensionScoreSchema,
  atomicity: qualityDimensionScoreSchema,
  unambiguity: qualityDimensionScoreSchema,
}) satisfies z.ZodType<RequirementQualityAssessment>;

export const qualityIssueSchema = z.object({
  code: z.enum([
    'VAGUE_WORDING',
    'UNMEASURABLE',
    'COMPOUND',
    'MISSING_CONDITIONS',
    'CONFLICTING',
    'INCOMPLETE',
    'UNTESTABLE',
  ]),
  message: z.string().min(1).max(400),
}) satisfies z.ZodType<QualityIssue>;

export const proposedAcceptanceCriterionSchema = z.object({
  id: z.string().min(1).max(60),
  statement: z.string().min(1).max(400),
  status: z.enum(['established', 'proposed']),
  requiresClientApproval: z.boolean(),
  basisNote: z.string().min(1).max(300),
}) satisfies z.ZodType<ProposedAcceptanceCriterion>;

export const duplicateCandidateSchema = z.object({
  id: z.string().min(1).max(60),
  requirementIdA: z.string().min(1).max(80),
  requirementIdB: z.string().min(1).max(80),
  overlapExplanation: z.string().min(1).max(400),
  scopeComparison: z.string().min(1).max(400),
  suggestedAction: z.enum(['merge', 'retain_separately', 'manual_review']),
  detectionMethod: z.enum(['deterministic_exact', 'ai_semantic']),
}) satisfies z.ZodType<DuplicateCandidate>;

export const refinementConflictSchema = z.object({
  id: z.string().min(1).max(60),
  relatedRequirementIds: z.array(z.string().min(1).max(80)).min(2).max(10),
  description: z.string().min(1).max(500),
  supportingEvidence: z.array(z.string().min(1).max(400)).max(6),
  potentialInterpretations: z.array(z.string().min(1).max(300)).max(6),
  clarificationQuestion: z.string().min(1).max(400),
}) satisfies z.ZodType<RefinementConflict>;

export const refinedRequirementSchema = z.object({
  id: z.string().min(1).max(80),
  originalRequirementId: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  refinedTitle: z.string().min(1).max(200),
  originalDescription: z.string().min(1).max(800),
  refinedDescription: z.string().min(1).max(800),
  requirementCategory: z.string().min(1).max(120),
  requirementType: requirementTypeSchema,
  additionalDimensions: z.array(requirementTypeSchema).max(6),
  originalClassification: discoveryStatusSchema,
  refinementStatus: refinementStatusSchema,
  evidenceStatus: evidenceVerificationStatusSchema,
  qualityAssessment: requirementQualityAssessmentSchema,
  qualityIssues: z.array(qualityIssueSchema).max(12),
  atomicityStatus: atomicityStatusSchema,
  parentRequirementId: z.string().min(1).max(80).nullable(),
  duplicateCandidates: z.array(z.string().min(1).max(80)).max(10),
  dependencies: z.array(z.string().min(1).max(80)).max(15),
  clarificationNeeded: z.boolean(),
  clarificationQuestion: z.string().max(500).nullable(),
  clarificationWhyItMatters: z.string().max(400).nullable(),
  implementationImpact: z.string().max(400).nullable(),
  proposedAcceptanceCriteria: z.array(proposedAcceptanceCriterionSchema).max(10),
  evidenceIds: z.array(z.string().min(1).max(40)).max(15),
  sourceIds: z.array(z.string().min(1).max(40)).max(10),
  refinementRationale: z.string().min(1).max(600),
  requiresClientApproval: z.boolean(),
}) satisfies z.ZodType<RefinedRequirement>;

export const rawRefinementOutputSchema = z.object({
  refinedRequirements: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        originalRequirementId: z.string().min(1).max(80),
        refinedTitle: z.string().min(1).max(200),
        refinedDescription: z.string().min(1).max(800),
        requirementCategory: z.string().min(1).max(120),
        requirementType: requirementTypeSchema,
        additionalDimensions: z.array(requirementTypeSchema).max(6).default([]),
        refinementStatus: refinementStatusSchema,
        qualityAssessment: requirementQualityAssessmentSchema,
        qualityIssues: z.array(qualityIssueSchema).max(12).default([]),
        atomicityStatus: atomicityStatusSchema,
        parentRequirementId: z.string().min(1).max(80).nullable().default(null),
        clarificationNeeded: z.boolean(),
        clarificationQuestion: z.string().max(500).nullable().default(null),
        clarificationWhyItMatters: z.string().max(400).nullable().default(null),
        implementationImpact: z.string().max(400).nullable().default(null),
        proposedAcceptanceCriteria: z
          .array(
            z.object({
              statement: z.string().min(1).max(400),
              status: z.enum(['established', 'proposed']),
              basisNote: z.string().min(1).max(300),
            }),
          )
          .max(10)
          .default([]),
        refinementRationale: z.string().min(1).max(600),
      }),
    )
    .max(50),
  duplicateCandidates: z
    .array(
      z.object({
        requirementIdA: z.string().min(1).max(80),
        requirementIdB: z.string().min(1).max(80),
        overlapExplanation: z.string().min(1).max(400),
        scopeComparison: z.string().min(1).max(400),
        suggestedAction: z.enum(['merge', 'retain_separately', 'manual_review']),
      }),
    )
    .max(30)
    .default([]),
  conflicts: z
    .array(
      z.object({
        relatedRequirementIds: z.array(z.string().min(1).max(80)).min(2).max(10),
        description: z.string().min(1).max(500),
        supportingEvidence: z.array(z.string().min(1).max(400)).max(6).default([]),
        potentialInterpretations: z.array(z.string().min(1).max(300)).max(6).default([]),
        clarificationQuestion: z.string().min(1).max(400),
      }),
    )
    .max(20)
    .default([]),
});

export const qualityDashboardAveragesSchema = z.object({
  clarity: z.number().min(0).max(5).nullable(),
  completeness: z.number().min(0).max(5).nullable(),
  consistency: z.number().min(0).max(5).nullable(),
  testability: z.number().min(0).max(5).nullable(),
  feasibility: z.number().min(0).max(5).nullable(),
  traceability: z.number().min(0).max(5).nullable(),
}) satisfies z.ZodType<QualityDashboardAverages>;

export const refinementSummarySchema = z.object({
  totalAssessed: z.number().int().min(0),
  needingRefinement: z.number().int().min(0),
  readyForReview: z.number().int().min(0),
  potentialDuplicates: z.number().int().min(0),
  compoundRequirements: z.number().int().min(0),
  requiringClarification: z.number().int().min(0),
  withAcceptanceCriteria: z.number().int().min(0),
  conflictsDetected: z.number().int().min(0),
  qualityAverages: qualityDashboardAveragesSchema,
}) satisfies z.ZodType<RefinementSummary>;

export const refinementMetaSchema = z.object({
  analysisMode: analysisModeSchema,
  provider: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  refinedAt: z.string().min(1),
  invalidIdsRemoved: z.number().int().min(0),
  deterministicDuplicatesAdded: z.number().int().min(0),
}) satisfies z.ZodType<RefinementMeta>;

export const requirementRefinementReportSchema = z.object({
  runId: z.string().min(1).max(100).nullable(),
  sourceFingerprint: z.string().min(1).max(120),
  verificationFingerprint: z.string().min(1).max(120),
  refinedRequirements: z.array(refinedRequirementSchema),
  duplicateCandidates: z.array(duplicateCandidateSchema),
  conflicts: z.array(refinementConflictSchema),
  summary: refinementSummarySchema,
  warnings: z.array(z.string()),
  meta: refinementMetaSchema,
  isStale: z.boolean(),
}) satisfies z.ZodType<RequirementRefinementReport>;

export const refineRequirementsRequestSchema = z.object({
  originalRequest: z.string().min(1).max(PROJECT_REQUEST_MAX_LENGTH),
  projectContext: projectContextSchema,
  discoveryData: requirementDiscoveryDataSchema,
  verificationReport: verificationAuditReportSchema,
  analysisMode: analysisModeSchema,
  runId: z.string().min(1).max(100).optional(),
}) satisfies z.ZodType<RefineRequirementsRequest>;

export const refineRequirementsResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: requirementRefinementReportSchema,
}) satisfies z.ZodType<RefineRequirementsResponse>;

export type RawRefinementOutput = z.infer<typeof rawRefinementOutputSchema>;
