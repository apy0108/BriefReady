import type {
  BriefAcceptanceCriterion,
  BriefApprovalStatus,
  BriefBusinessObjective,
  BriefDependencyEntry,
  BriefImplementationStage,
  BriefRequirementEntry,
  BriefRiskEntry,
  BriefScopeSection,
  BriefStakeholderEntry,
  BriefTechnicalItem,
  BriefTraceability,
  BriefWorkflowEntry,
  GenerateProjectBriefRequest,
  GenerateProjectBriefResponse,
  StructuredProjectBrief,
} from '@briefready/shared-types';
import { z } from 'zod';
import {
  evidenceVerificationStatusSchema,
  verificationAuditReportSchema,
} from './evidence-verification.js';
import {
  analysisModeSchema,
  contextBasisSchema,
  PROJECT_REQUEST_MAX_LENGTH,
  projectContextSchema,
} from './project-understanding.js';
import {
  discoveryStatusSchema,
  relationshipTypeSchema,
  requirementDiscoveryDataSchema,
} from './requirement-discovery.js';
import {
  moscowCategorySchema,
  requirementPrioritisationReportSchema,
  requirementPrioritySchema,
} from './requirement-prioritisation.js';
import {
  approvalStatusSchema,
  requirementRefinementReportSchema,
} from './requirement-refinement.js';

export const briefApprovalStatusSchema = z.enum([
  'draft',
  'needs_review',
  'partially_approved',
  'approved',
  'stale',
]) satisfies z.ZodType<BriefApprovalStatus>;

export const briefTraceabilitySchema = z.object({
  requirementIds: z.array(z.string()),
  evidenceIds: z.array(z.string()),
  sourceIds: z.array(z.string()),
  basis: z.enum(['explicit', 'inferred', 'mixed', 'unknown']),
}) satisfies z.ZodType<BriefTraceability>;

export const briefBusinessObjectiveSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(600),
  businessValue: z.string().min(1).max(400),
  relatedRequirementIds: z.array(z.string()),
  evidenceBasis: contextBasisSchema,
  reviewStatus: z.enum(['confirmed', 'needs_review']),
}) satisfies z.ZodType<BriefBusinessObjective>;

export const briefScopeSectionSchema = z.object({
  inScope: z.array(z.object({ text: z.string(), requirementIds: z.array(z.string()) })),
  outOfScope: z.array(z.object({ text: z.string(), basis: z.string() })),
  notYetDecided: z.array(z.object({ text: z.string(), requirementIds: z.array(z.string()) })),
}) satisfies z.ZodType<BriefScopeSection>;

export const briefRequirementEntrySchema = z.object({
  requirementId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  category: z.string().min(1),
  priority: requirementPrioritySchema,
  moscow: moscowCategorySchema,
  evidenceClassification: discoveryStatusSchema,
  verificationStatus: evidenceVerificationStatusSchema,
  approvalStatus: approvalStatusSchema,
  dependencies: z.array(z.string()),
  acceptanceCriteria: z.array(
    z.object({
      statement: z.string(),
      status: z.enum(['established', 'proposed']),
      requiresClientApproval: z.boolean(),
    }),
  ),
  evidenceIds: z.array(z.string()),
  sourceIds: z.array(z.string()),
}) satisfies z.ZodType<BriefRequirementEntry>;

export const briefStakeholderEntrySchema = z.object({
  name: z.string().min(1),
  roleType: z.enum(['primary_user', 'secondary_user', 'stakeholder']),
  responsibilities: z.string().min(1),
  basis: contextBasisSchema,
  evidence: z.string().nullable(),
}) satisfies z.ZodType<BriefStakeholderEntry>;

export const briefWorkflowEntrySchema = z.object({
  name: z.string().min(1),
  actor: z.string().min(1),
  purpose: z.string().min(1),
  preconditions: z.string().nullable(),
  mainSteps: z.array(z.string()),
  expectedOutcome: z.string().nullable(),
  relatedRequirementIds: z.array(z.string()),
  unresolvedDecisions: z.array(z.string()),
  basis: contextBasisSchema,
}) satisfies z.ZodType<BriefWorkflowEntry>;

export const briefTechnicalItemSchema = z.object({
  area: z.string().min(1),
  value: z.string().min(1),
  status: z.enum(['specified', 'undecided', 'recommendation']),
  basisNote: z.string().min(1),
}) satisfies z.ZodType<BriefTechnicalItem>;

export const briefDependencyEntrySchema = z.object({
  id: z.string().min(1),
  sourceId: z.string().min(1),
  targetId: z.string().min(1),
  relationshipType: relationshipTypeSchema,
  origin: z.enum(['explicit', 'suggested']),
  explanation: z.string().min(1),
}) satisfies z.ZodType<BriefDependencyEntry>;

export const briefImplementationStageSchema = z.object({
  order: z.number().int().min(1),
  stageName: z.string().min(1),
  objective: z.string().min(1),
  requirementIds: z.array(z.string()),
  prerequisites: z.array(z.string()),
  blockers: z.array(z.string()),
  clarificationsRequired: z.array(z.string()),
}) satisfies z.ZodType<BriefImplementationStage>;

export const briefRiskEntrySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  severity: z.enum(['high', 'medium', 'low']),
  mitigationSuggestion: z.string().nullable(),
  relatedRequirementIds: z.array(z.string()),
  evidenceBasis: z.enum(['explicit', 'inferred']),
  reviewStatus: z.literal('needs_review'),
}) satisfies z.ZodType<BriefRiskEntry>;

export const briefAcceptanceCriterionSchema = z.object({
  id: z.string().min(1),
  requirementId: z.string().min(1),
  description: z.string().min(1),
  status: z.enum(['established', 'proposed']),
  requiresClientApproval: z.boolean(),
  basisNote: z.string().min(1),
}) satisfies z.ZodType<BriefAcceptanceCriterion>;

export const structuredProjectBriefSchema = z.object({
  briefId: z.string().min(1),
  runId: z.string().nullable(),
  sourceFingerprint: z.string().min(1),
  contextFingerprint: z.string().min(1),
  discoveryFingerprint: z.string().min(1),
  verificationFingerprint: z.string().min(1),
  refinementFingerprint: z.string().min(1),
  prioritisationFingerprint: z.string().min(1),
  overview: z.object({
    projectName: z.string().min(1),
    projectType: z.string().min(1),
    domain: z.string().min(1),
    description: z.string().min(1),
    primaryObjective: z.string().min(1),
    intendedOutcome: z.string().nullable(),
    keyStakeholders: z.array(z.string()),
    primaryUsers: z.array(z.string()),
  }),
  executiveSummary: z.object({
    title: z.string().min(1),
    narrative: z.string().min(1),
    keyCapabilities: z.array(z.string()),
    importantUnresolvedDecisions: z.array(z.string()),
    traceability: briefTraceabilitySchema,
  }),
  businessObjectives: z.array(briefBusinessObjectiveSchema),
  scope: briefScopeSectionSchema,
  functionalRequirements: z.array(briefRequirementEntrySchema),
  nonFunctionalRequirements: z.array(briefRequirementEntrySchema),
  usersAndStakeholders: z.array(briefStakeholderEntrySchema),
  userWorkflows: z.array(briefWorkflowEntrySchema),
  technicalConsiderations: z.array(briefTechnicalItemSchema),
  dependenciesAndConstraints: z.object({
    dependencies: z.array(briefDependencyEntrySchema),
    constraints: z.array(z.string()),
    note: z.string().min(1),
  }),
  implementationPlan: z.object({
    stages: z.array(briefImplementationStageSchema),
    note: z.string().min(1),
  }),
  assumptionsAndDecisions: z.object({
    confirmedInformation: z.array(z.string()),
    inferredAssumptions: z.array(z.string()),
    unresolvedDecisions: z.array(z.string()),
    recommendations: z.array(z.string()),
  }),
  risksAndMitigations: z.array(briefRiskEntrySchema),
  acceptanceCriteria: z.array(briefAcceptanceCriterionSchema),
  summary: z.object({
    sectionCount: z.number().int().min(1),
    totalRequirements: z.number().int().min(0),
    criticalAndHighCount: z.number().int().min(0),
    unresolvedDecisionsCount: z.number().int().min(0),
    itemsRequiringApproval: z.number().int().min(0),
  }),
  warnings: z.array(z.string()),
  meta: z.object({
    analysisMode: analysisModeSchema,
    provider: z.string().min(1),
    model: z.string().min(1),
    promptVersion: z.string().min(1),
    generatedAt: z.string().min(1),
    invalidReferencesRemoved: z.number().int().min(0),
    duplicatesRemoved: z.number().int().min(0),
  }),
  isStale: z.boolean(),
  staleReasons: z.array(z.string()),
}) satisfies z.ZodType<StructuredProjectBrief>;

/**
 * Compact AI synthesis schema — AI writes narrative prose only; all factual IDs,
 * priorities, verification statuses, acceptance criteria, and dependencies are
 * hydrated deterministically from Phases 3–7 upstream data.
 */
export const rawProjectBriefOutputSchema = z.object({
  executiveSummaryNarrative: z.string().min(1).max(1200),
  overviewDescription: z.string().min(1).max(800),
  keyCapabilities: z.array(z.string().min(1).max(200)).max(12).default([]),
  businessObjectives: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        description: z.string().min(1).max(500),
        businessValue: z.string().min(1).max(300),
        relatedRequirementIds: z.array(z.string()).max(10).default([]),
      }),
    )
    .max(8)
    .default([]),
  workflowNarratives: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        preconditions: z.string().max(300).nullable().default(null),
        mainSteps: z.array(z.string().min(1).max(250)).max(8).default([]),
        relatedRequirementIds: z.array(z.string()).max(10).default([]),
        unresolvedDecisions: z.array(z.string().min(1).max(250)).max(6).default([]),
      }),
    )
    .max(10)
    .default([]),
  technicalRecommendations: z
    .array(
      z.object({
        area: z.string().min(1).max(120),
        recommendation: z.string().min(1).max(300),
      }),
    )
    .max(8)
    .default([]),
  recommendations: z.array(z.string().min(1).max(300)).max(10).default([]),
});

export type RawProjectBriefOutput = z.infer<typeof rawProjectBriefOutputSchema>;

export const generateProjectBriefRequestSchema = z.object({
  originalRequest: z.string().min(1).max(PROJECT_REQUEST_MAX_LENGTH),
  projectContext: projectContextSchema,
  discoveryData: requirementDiscoveryDataSchema,
  verificationReport: verificationAuditReportSchema,
  refinementReport: requirementRefinementReportSchema,
  prioritisationReport: requirementPrioritisationReportSchema,
  approvalOverrides: z.record(z.string(), approvalStatusSchema).optional(),
  analysisMode: analysisModeSchema,
  runId: z.string().min(1).max(100).optional(),
}) satisfies z.ZodType<GenerateProjectBriefRequest>;

export const generateProjectBriefResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: structuredProjectBriefSchema,
}) satisfies z.ZodType<GenerateProjectBriefResponse>;
