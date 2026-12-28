import type {
  BlockedRequirement,
  DependencyApproval,
  DependencyApprovalStatus,
  DependencyGraph,
  DependencyGraphNode,
  DependencyRelationship,
  DependencyValidationIssue,
  DependencyValidationIssueType,
  ImplementationEffort,
  ImplementationSequence,
  ImplementationSequenceItem,
  ImplementationStage,
  IndependentRequirement,
  MoSCoWCategory,
  PrioritisationMeta,
  PrioritisationSummary,
  PrioritiseRequirementsRequest,
  PrioritiseRequirementsResponse,
  PriorityApproval,
  PriorityApprovalStatus,
  PriorityAssessment,
  PriorityDimension,
  RequirementPrioritisationReport,
  RequirementPriority,
  WhatIfScenario,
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
  relationshipTypeSchema,
  requirementDiscoveryDataSchema,
} from './requirement-discovery.js';
import { requirementRefinementReportSchema } from './requirement-refinement.js';

export const requirementPrioritySchema = z.enum([
  'critical',
  'high',
  'medium',
  'low',
  'deferred',
]) satisfies z.ZodType<RequirementPriority>;

export const moscowCategorySchema = z.enum([
  'must_have',
  'should_have',
  'could_have',
  'wont_have_for_now',
]) satisfies z.ZodType<MoSCoWCategory>;

export const implementationEffortSchema = z.enum([
  'small',
  'medium',
  'large',
  'extra_large',
  'unknown',
]) satisfies z.ZodType<ImplementationEffort>;

export const dependencyApprovalStatusSchema = z.enum([
  'pending',
  'accepted',
  'rejected',
  'needs_clarification',
]) satisfies z.ZodType<DependencyApprovalStatus>;

export const priorityApprovalStatusSchema = z.enum([
  'pending',
  'accepted',
  'overridden',
  'deferred',
]) satisfies z.ZodType<PriorityApprovalStatus>;

export const dependencyValidationIssueTypeSchema = z.enum([
  'CIRCULAR_DEPENDENCY',
  'SELF_DEPENDENCY',
  'INVALID_REQUIREMENT_REFERENCE',
  'DUPLICATE_EDGE',
  'CONTRADICTORY_RELATIONSHIP',
  'STALE_OR_INVALID_REQUIREMENT',
]) satisfies z.ZodType<DependencyValidationIssueType>;

export const priorityDimensionSchema = z.object({
  score: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
    .nullable(),
  explanation: z.string().min(1).max(300),
}) satisfies z.ZodType<PriorityDimension>;

export const priorityAssessmentSchema = z.object({
  requirementId: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  businessValue: priorityDimensionSchema,
  userImpact: priorityDimensionSchema,
  risk: priorityDimensionSchema,
  urgency: priorityDimensionSchema,
  effort: implementationEffortSchema,
  effortExplanation: z.string().min(1).max(300),
  priorityScore: z.number().min(1).max(5).nullable(),
  scoreBreakdown: z.string().min(1).max(400),
  priority: requirementPrioritySchema,
  priorityRationale: z.string().min(1).max(500),
  moscow: moscowCategorySchema,
  moscowRationale: z.string().min(1).max(400),
  evidenceConfidence: evidenceVerificationStatusSchema,
  clarificationRequired: z.boolean(),
  recommendedStage: z.string().min(1).max(100),
  stageRationale: z.string().min(1).max(400),
  isBlocked: z.boolean(),
  isIndependent: z.boolean(),
}) satisfies z.ZodType<PriorityAssessment>;

export const dependencyRelationshipSchema = z.object({
  id: z.string().min(1).max(60),
  sourceId: z.string().min(1).max(80),
  targetId: z.string().min(1).max(80),
  relationshipType: relationshipTypeSchema,
  explanation: z.string().min(1).max(400),
  evidenceBasis: z.string().min(1).max(300),
  confidence: z.enum(['high', 'medium', 'low']),
  origin: z.enum(['explicit', 'suggested']),
  requiresHumanConfirmation: z.boolean(),
}) satisfies z.ZodType<DependencyRelationship>;

export const dependencyValidationIssueSchema = z.object({
  id: z.string().min(1).max(60),
  issueType: dependencyValidationIssueTypeSchema,
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  affectedRequirementIds: z.array(z.string().min(1).max(80)),
  message: z.string().min(1).max(500),
  recommendedAction: z.string().min(1).max(400),
}) satisfies z.ZodType<DependencyValidationIssue>;

export const dependencyGraphNodeSchema = z.object({
  requirementId: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  priority: requirementPrioritySchema,
  evidenceConfidence: evidenceVerificationStatusSchema,
  isBlocked: z.boolean(),
  isIndependent: z.boolean(),
  inCycle: z.boolean(),
  incomingCount: z.number().int().min(0),
  outgoingCount: z.number().int().min(0),
}) satisfies z.ZodType<DependencyGraphNode>;

export const dependencyGraphSchema = z.object({
  nodes: z.array(dependencyGraphNodeSchema),
  edges: z.array(dependencyRelationshipSchema),
  cycles: z.array(z.array(z.string().min(1))),
  validationIssues: z.array(dependencyValidationIssueSchema),
}) satisfies z.ZodType<DependencyGraph>;

export const implementationSequenceItemSchema = z.object({
  requirementId: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  priority: requirementPrioritySchema,
  effort: implementationEffortSchema,
  stageName: z.string().min(1).max(100),
  reason: z.string().min(1).max(400),
  prerequisites: z.array(z.string().min(1).max(80)),
  enables: z.array(z.string().min(1).max(80)),
  isBlocked: z.boolean(),
  clarificationRequired: z.boolean(),
}) satisfies z.ZodType<ImplementationSequenceItem>;

export const implementationStageSchema = z.object({
  order: z.number().int().min(1),
  stageName: z.string().min(1).max(100),
  description: z.string().min(1).max(400),
  items: z.array(implementationSequenceItemSchema),
}) satisfies z.ZodType<ImplementationStage>;

export const implementationSequenceSchema = z.object({
  stages: z.array(implementationStageSchema),
  orderedRequirementIds: z.array(z.string().min(1).max(80)),
  note: z.string().min(1).max(400),
}) satisfies z.ZodType<ImplementationSequence>;

export const blockedRequirementSchema = z.object({
  requirementId: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  blockingRequirementIds: z.array(z.string().min(1).max(80)),
  reason: z.string().min(1).max(400),
  suggestedResolution: z.string().min(1).max(400),
}) satisfies z.ZodType<BlockedRequirement>;

export const independentRequirementSchema = z.object({
  requirementId: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  reason: z.string().min(1).max(400),
}) satisfies z.ZodType<IndependentRequirement>;

export const whatIfScenarioSchema = z.object({
  requirementId: z.string().min(1).max(80),
  temporaryPriority: requirementPrioritySchema.optional(),
  postponed: z.boolean().optional(),
}) satisfies z.ZodType<WhatIfScenario>;

export const priorityApprovalSchema = z.object({
  requirementId: z.string().min(1).max(80),
  status: priorityApprovalStatusSchema,
  selectedPriority: requirementPrioritySchema.optional(),
  selectedMoSCoW: moscowCategorySchema.optional(),
  rationale: z.string().max(400).optional(),
  updatedAt: z.string().min(1),
}) satisfies z.ZodType<PriorityApproval>;

export const dependencyApprovalSchema = z.object({
  dependencyId: z.string().min(1).max(60),
  status: dependencyApprovalStatusSchema,
  rationale: z.string().max(400).optional(),
  updatedAt: z.string().min(1),
}) satisfies z.ZodType<DependencyApproval>;

export const prioritisationSummarySchema = z.object({
  totalRequirements: z.number().int().min(0),
  critical: z.number().int().min(0),
  high: z.number().int().min(0),
  medium: z.number().int().min(0),
  low: z.number().int().min(0),
  deferred: z.number().int().min(0),
  needsReview: z.number().int().min(0),
  blocked: z.number().int().min(0),
  independent: z.number().int().min(0),
  cyclesDetected: z.number().int().min(0),
  validationIssues: z.number().int().min(0),
}) satisfies z.ZodType<PrioritisationSummary>;

export const prioritisationMetaSchema = z.object({
  analysisMode: analysisModeSchema,
  provider: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  generatedAt: z.string().min(1),
  weightsUsed: z.object({
    businessValue: z.number().positive(),
    userImpact: z.number().positive(),
    risk: z.number().positive(),
    urgency: z.number().positive(),
  }),
  invalidIdsRemoved: z.number().int().min(0),
  duplicatesRemoved: z.number().int().min(0),
}) satisfies z.ZodType<PrioritisationMeta>;

export const requirementPrioritisationReportSchema = z.object({
  runId: z.string().min(1).max(100).nullable(),
  sourceFingerprint: z.string().min(1).max(120),
  verificationFingerprint: z.string().min(1).max(120),
  refinementFingerprint: z.string().min(1).max(120),
  assessments: z.array(priorityAssessmentSchema),
  dependencyGraph: dependencyGraphSchema,
  implementationSequence: implementationSequenceSchema,
  blockedRequirements: z.array(blockedRequirementSchema),
  independentRequirements: z.array(independentRequirementSchema),
  summary: prioritisationSummarySchema,
  warnings: z.array(z.string()),
  meta: prioritisationMetaSchema,
  isStale: z.boolean(),
}) satisfies z.ZodType<RequirementPrioritisationReport>;

export const rawPrioritisationOutputSchema = z.object({
  assessments: z
    .array(
      z.object({
        requirementId: z.string().min(1).max(80),
        businessValue: priorityDimensionSchema,
        userImpact: priorityDimensionSchema,
        risk: priorityDimensionSchema,
        urgency: priorityDimensionSchema,
        effort: implementationEffortSchema,
        effortExplanation: z.string().min(1).max(300),
        priorityRationale: z.string().min(1).max(500),
        moscow: moscowCategorySchema,
        moscowRationale: z.string().min(1).max(400),
        recommendedStage: z.string().min(1).max(100),
        stageRationale: z.string().min(1).max(400),
      }),
    )
    .max(50),
  dependencies: z
    .array(
      z.object({
        sourceId: z.string().min(1).max(80),
        targetId: z.string().min(1).max(80),
        relationshipType: relationshipTypeSchema,
        explanation: z.string().min(1).max(400),
        evidenceBasis: z.string().min(1).max(300),
        confidence: z.enum(['high', 'medium', 'low']),
        origin: z.enum(['explicit', 'suggested']).default('suggested'),
      }),
    )
    .max(60)
    .default([]),
});

export type RawPrioritisationOutput = z.infer<typeof rawPrioritisationOutputSchema>;

export const prioritiseRequirementsRequestSchema = z.object({
  originalRequest: z.string().min(1).max(PROJECT_REQUEST_MAX_LENGTH),
  projectContext: projectContextSchema,
  discoveryData: requirementDiscoveryDataSchema,
  verificationReport: verificationAuditReportSchema,
  refinementReport: requirementRefinementReportSchema,
  analysisMode: analysisModeSchema,
  runId: z.string().min(1).max(100).optional(),
}) satisfies z.ZodType<PrioritiseRequirementsRequest>;

export const prioritiseRequirementsResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: requirementPrioritisationReportSchema,
}) satisfies z.ZodType<PrioritiseRequirementsResponse>;
