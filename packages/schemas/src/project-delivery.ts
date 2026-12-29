import type {
  ClientClarificationQuestion,
  DefinitionOfDoneEntry,
  DeliverableApprovalStatus,
  DeliverableClassification,
  DeliverableCompletionCondition,
  DeliverableDeliveryStatus,
  DeliveryTraceabilityRow,
  DoDCompletionStatus,
  DoDLevel,
  DoDVerificationMethod,
  DuplicateDeliverableCandidate,
  DuplicateQuestionCandidate,
  GenerateProjectDeliveryRequest,
  GenerateProjectDeliveryResponse,
  ProjectDeliverable,
  ProjectDeliveryReport,
  QuestionPriority,
  QuestionResponseStatus,
} from '@briefready/shared-types';
import { z } from 'zod';
import {
  evidenceVerificationStatusSchema,
  verificationAuditReportSchema,
} from './evidence-verification.js';
import { structuredProjectBriefSchema } from './project-brief.js';
import {
  analysisModeSchema,
  PROJECT_REQUEST_MAX_LENGTH,
  projectContextSchema,
} from './project-understanding.js';
import { requirementDiscoveryDataSchema } from './requirement-discovery.js';
import {
  requirementPrioritisationReportSchema,
  requirementPrioritySchema,
} from './requirement-prioritisation.js';
import {
  approvalStatusSchema,
  requirementRefinementReportSchema,
} from './requirement-refinement.js';

export const deliverableClassificationSchema = z.enum([
  'established',
  'proposed',
  'unresolved',
  'out_of_scope',
]) satisfies z.ZodType<DeliverableClassification>;

export const deliverableApprovalStatusSchema = z.enum([
  'pending_review',
  'approved',
  'rejected',
  'needs_clarification',
  'out_of_scope',
]) satisfies z.ZodType<DeliverableApprovalStatus>;

export const deliverableDeliveryStatusSchema = z.enum([
  'not_started',
  'in_progress',
  'completed',
  'blocked',
]) satisfies z.ZodType<DeliverableDeliveryStatus>;

export const deliverableCompletionConditionSchema = z.object({
  id: z.string().min(1),
  statement: z.string().min(1),
  status: z.enum(['established', 'proposed']),
  requiresClientApproval: z.boolean(),
}) satisfies z.ZodType<DeliverableCompletionCondition>;

export const projectDeliverableSchema = z.object({
  deliverableId: z.string().min(1),
  parentDeliverableId: z.string().nullable(),
  title: z.string().min(1),
  description: z.string().min(1),
  category: z.string().min(1),
  classification: deliverableClassificationSchema,
  relatedRequirementIds: z.array(z.string()),
  relatedAcceptanceCriteriaIds: z.array(z.string()),
  evidenceIds: z.array(z.string()),
  priority: requirementPrioritySchema,
  deliveryStatus: deliverableDeliveryStatusSchema,
  evidenceStatus: evidenceVerificationStatusSchema,
  approvalStatus: deliverableApprovalStatusSchema,
  dependencies: z.array(z.string()),
  dependencyOrigin: z.array(
    z.object({
      targetDeliverableId: z.string().min(1),
      origin: z.enum(['explicit', 'suggested']),
    }),
  ),
  assumptions: z.array(z.string()),
  exclusions: z.array(z.string()),
  completionConditions: z.array(deliverableCompletionConditionSchema),
  clientApprovalRequired: z.boolean(),
  rationale: z.string().min(1),
}) satisfies z.ZodType<ProjectDeliverable>;

export const duplicateDeliverableCandidateSchema = z.object({
  id: z.string().min(1),
  deliverableIdA: z.string().min(1),
  deliverableIdB: z.string().min(1),
  explanation: z.string().min(1),
  suggestedAction: z.enum(['consolidate', 'keep_separate', 'manual_review']),
}) satisfies z.ZodType<DuplicateDeliverableCandidate>;

export const questionPrioritySchema = z.enum([
  'critical',
  'high',
  'medium',
  'low',
]) satisfies z.ZodType<QuestionPriority>;

export const questionResponseStatusSchema = z.enum([
  'unanswered',
  'answered',
  'needs_follow_up',
  'rejected',
  'deferred',
]) satisfies z.ZodType<QuestionResponseStatus>;

export const clientClarificationQuestionSchema = z.object({
  questionId: z.string().min(1),
  questionTitle: z.string().min(1),
  questionText: z.string().min(1),
  category: z.string().min(1),
  relatedRequirementIds: z.array(z.string()),
  relatedDeliverableIds: z.array(z.string()),
  originatingIssueIds: z.array(z.string()),
  priority: questionPrioritySchema,
  urgency: questionPrioritySchema,
  blocksImplementation: z.boolean(),
  blockedRequirementIds: z.array(z.string()),
  impactIfUnanswered: z.string().min(1),
  suggestedAnswerOptions: z.array(z.string()),
  rationale: z.string().min(1),
  recommendedDecisionDeadline: z.string().nullable(),
  responseStatus: questionResponseStatusSchema,
  clientAnswer: z.string().nullable(),
  answerDate: z.string().nullable(),
  supportingNotes: z.string().nullable(),
  approvalStatus: approvalStatusSchema,
}) satisfies z.ZodType<ClientClarificationQuestion>;

export const duplicateQuestionCandidateSchema = z.object({
  id: z.string().min(1),
  questionIdA: z.string().min(1),
  questionIdB: z.string().min(1),
  similarityScore: z.number().min(0).max(1),
  explanation: z.string().min(1),
  suggestedAction: z.enum(['consolidate', 'keep_separate', 'manual_review']),
}) satisfies z.ZodType<DuplicateQuestionCandidate>;

export const dodLevelSchema = z.enum([
  'requirement',
  'deliverable',
  'project',
]) satisfies z.ZodType<DoDLevel>;

export const dodCompletionStatusSchema = z.enum([
  'not_started',
  'in_progress',
  'completed',
  'blocked',
  'waived',
  'needs_review',
]) satisfies z.ZodType<DoDCompletionStatus>;

export const dodVerificationMethodSchema = z.enum([
  'Functional Testing',
  'Manual Review',
  'Automated Testing',
  'Integration Testing',
  'Security Review',
  'Performance Testing',
  'Accessibility Review',
  'Documentation Review',
  'Client Acceptance',
  'Deployment Verification',
]) satisfies z.ZodType<DoDVerificationMethod>;

export const definitionOfDoneEntrySchema = z.object({
  dodItemId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  level: dodLevelSchema,
  relatedRequirementIds: z.array(z.string()),
  relatedDeliverableIds: z.array(z.string()),
  relatedAcceptanceCriteriaIds: z.array(z.string()),
  prerequisiteRequirementIds: z.array(z.string()),
  prerequisiteDeliverableIds: z.array(z.string()),
  category: z.string().min(1),
  verificationMethod: dodVerificationMethodSchema,
  evidenceRequired: z.string().min(1),
  priority: questionPrioritySchema,
  status: dodCompletionStatusSchema,
  approvalStatus: approvalStatusSchema,
  requiresClientApproval: z.boolean(),
  rationale: z.string().min(1),
}) satisfies z.ZodType<DefinitionOfDoneEntry>;

export const deliveryTraceabilityRowSchema = z.object({
  requirementId: z.string().min(1),
  requirementTitle: z.string().min(1),
  priority: requirementPrioritySchema,
  evidenceIds: z.array(z.string()),
  acceptanceCriteriaIds: z.array(z.string()),
  deliverableIds: z.array(z.string()),
  questionIds: z.array(z.string()),
  dodItemIds: z.array(z.string()),
}) satisfies z.ZodType<DeliveryTraceabilityRow>;

export const projectDeliveryReportSchema = z.object({
  deliveryId: z.string().min(1),
  runId: z.string().nullable(),
  sourceFingerprint: z.string().min(1),
  contextFingerprint: z.string().min(1),
  discoveryFingerprint: z.string().min(1),
  verificationFingerprint: z.string().min(1),
  refinementFingerprint: z.string().min(1),
  prioritisationFingerprint: z.string().min(1),
  briefFingerprint: z.string().min(1),
  deliverables: z.array(projectDeliverableSchema),
  duplicateDeliverables: z.array(duplicateDeliverableCandidateSchema),
  questions: z.array(clientClarificationQuestionSchema),
  duplicateQuestions: z.array(duplicateQuestionCandidateSchema),
  definitionOfDone: z.array(definitionOfDoneEntrySchema),
  traceability: z.array(deliveryTraceabilityRowSchema),
  summary: z.object({
    totalDeliverables: z.number().int().min(0),
    establishedDeliverables: z.number().int().min(0),
    proposedDeliverables: z.number().int().min(0),
    unresolvedDeliverables: z.number().int().min(0),
    outOfScopeDeliverables: z.number().int().min(0),
    totalQuestions: z.number().int().min(0),
    criticalQuestions: z.number().int().min(0),
    highQuestions: z.number().int().min(0),
    blockingQuestions: z.number().int().min(0),
    duplicateQuestionPairs: z.number().int().min(0),
    totalDoDItems: z.number().int().min(0),
    requirementLevelDoD: z.number().int().min(0),
    deliverableLevelDoD: z.number().int().min(0),
    projectLevelDoD: z.number().int().min(0),
  }),
  warnings: z.array(z.string()),
  meta: z.object({
    analysisMode: analysisModeSchema,
    provider: z.string().min(1),
    model: z.string().min(1),
    promptVersion: z.string().min(1),
    generatedAt: z.string().min(1),
    invalidReferencesRemoved: z.number().int().min(0),
    duplicatesFlagged: z.number().int().min(0),
  }),
  isStale: z.boolean(),
  staleReasons: z.array(z.string()),
  affectedGroups: z.array(z.enum(['deliverables', 'questions', 'dod'])),
}) satisfies z.ZodType<ProjectDeliveryReport>;

export const rawProjectDeliveryOutputSchema = z.object({
  deliverables: z
    .array(
      z.object({
        tempKey: z.string().min(1).max(60),
        parentTempKey: z.string().max(60).nullable().default(null),
        title: z.string().min(1).max(200),
        description: z.string().min(1).max(500),
        category: z.string().min(1).max(120),
        classification: deliverableClassificationSchema,
        relatedRequirementIds: z.array(z.string()).max(20).default([]),
        relatedAcceptanceCriteriaIds: z.array(z.string()).max(20).default([]),
        assumptions: z.array(z.string().max(250)).max(8).default([]),
        exclusions: z.array(z.string().max(250)).max(8).default([]),
        completionConditions: z
          .array(
            z.object({
              statement: z.string().min(1).max(250),
              status: z.enum(['established', 'proposed']),
            }),
          )
          .max(8)
          .default([]),
        rationale: z.string().min(1).max(400),
      }),
    )
    .max(25)
    .default([]),
  questions: z
    .array(
      z.object({
        questionTitle: z.string().min(1).max(200),
        questionText: z.string().min(1).max(500),
        category: z.string().min(1).max(120),
        relatedRequirementIds: z.array(z.string()).max(15).default([]),
        relatedDeliverableTempKeys: z.array(z.string()).max(10).default([]),
        originatingIssueIds: z.array(z.string()).max(10).default([]),
        priority: questionPrioritySchema,
        urgency: questionPrioritySchema,
        impactIfUnanswered: z.string().min(1).max(350),
        suggestedAnswerOptions: z.array(z.string().max(200)).max(6).default([]),
        rationale: z.string().min(1).max(350),
      }),
    )
    .max(30)
    .default([]),
  definitionOfDone: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        description: z.string().min(1).max(400),
        level: dodLevelSchema,
        relatedRequirementIds: z.array(z.string()).max(20).default([]),
        relatedDeliverableTempKeys: z.array(z.string()).max(10).default([]),
        relatedAcceptanceCriteriaIds: z.array(z.string()).max(20).default([]),
        category: z.string().min(1).max(120),
        verificationMethod: dodVerificationMethodSchema,
        evidenceRequired: z.string().min(1).max(250),
        priority: questionPrioritySchema,
        requiresClientApproval: z.boolean().default(false),
        rationale: z.string().min(1).max(350),
      }),
    )
    .max(35)
    .default([]),
});

export type RawProjectDeliveryOutput = z.infer<typeof rawProjectDeliveryOutputSchema>;

export const generateProjectDeliveryRequestSchema = z.object({
  originalRequest: z.string().min(1).max(PROJECT_REQUEST_MAX_LENGTH),
  projectContext: projectContextSchema,
  discoveryData: requirementDiscoveryDataSchema,
  verificationReport: verificationAuditReportSchema,
  refinementReport: requirementRefinementReportSchema,
  prioritisationReport: requirementPrioritisationReportSchema,
  projectBrief: structuredProjectBriefSchema,
  analysisMode: analysisModeSchema,
  runId: z.string().min(1).max(100).optional(),
}) satisfies z.ZodType<GenerateProjectDeliveryRequest>;

export const generateProjectDeliveryResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: projectDeliveryReportSchema,
}) satisfies z.ZodType<GenerateProjectDeliveryResponse>;
