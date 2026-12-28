import type {
  DependencyInsight,
  DiscoveredRequirement,
  DiscoveryBasis,
  DiscoveryImportance,
  DiscoveryStatus,
  DiscoverySummary,
  FindingSeverity,
  MissingInformationItem,
  ProjectScopeSummary,
  RelationshipType,
  RequirementAmbiguity,
  RequirementContradiction,
  RequirementDiscoveryData,
  RequirementDiscoveryMeta,
  RequirementDiscoveryRequest,
  RequirementDiscoveryResponse,
  RequirementEvidence,
  RequirementType,
  RiskOrConstraint,
} from '@briefready/shared-types';
import { z } from 'zod';
import {
  analysisModeSchema,
  PROJECT_REQUEST_MAX_LENGTH,
  PROJECT_REQUEST_MIN_LENGTH,
  projectContextSchema,
} from './project-understanding.js';

export const requirementTypeSchema = z.enum([
  'functional',
  'non_functional',
  'user_stakeholder',
  'business',
  'technical',
  'data',
  'constraint',
  'content',
  'integration',
  'operational',
  'security_privacy',
  'performance_scalability',
  'responsibility',
]) satisfies z.ZodType<RequirementType>;

export const discoveryStatusSchema = z.enum([
  'confirmed',
  'unclear',
  'inferred',
  'missing',
]) satisfies z.ZodType<DiscoveryStatus>;

export const discoveryBasisSchema = z.enum([
  'explicit',
  'inferred',
]) satisfies z.ZodType<DiscoveryBasis>;

export const discoveryImportanceSchema = z.enum([
  'critical',
  'high',
  'medium',
  'low',
]) satisfies z.ZodType<DiscoveryImportance>;

export const findingSeveritySchema = z.enum([
  'high',
  'medium',
  'low',
]) satisfies z.ZodType<FindingSeverity>;

export const relationshipTypeSchema = z.enum([
  'depends_on',
  'requires',
  'blocks',
  'conflicts_with',
  'supports',
]) satisfies z.ZodType<RelationshipType>;

export const projectScopeSummarySchema = z.object({
  problemStatement: z.string().min(1).max(600),
  expectedOutcome: z.string().min(1).max(600),
  targetUsersSummary: z.string().min(1).max(400),
  coreActivities: z.array(z.string().min(1).max(200)).max(20),
  explicitlyIncluded: z.array(z.string().min(1).max(250)).max(25),
  potentiallyOutOfScope: z.array(z.string().min(1).max(250)).max(20),
}) satisfies z.ZodType<ProjectScopeSummary>;

export const missingInformationItemSchema = z.object({
  id: z.string().min(1).max(80),
  topic: z.string().min(1).max(200),
  whyItMatters: z.string().min(1).max(500),
  implementationImpact: z.string().min(1).max(500),
  clarificationQuestion: z.string().min(1).max(500),
  severity: findingSeveritySchema,
}) satisfies z.ZodType<MissingInformationItem>;

export const requirementAmbiguitySchema = z.object({
  id: z.string().min(1).max(80),
  originalStatement: z.string().min(1).max(600),
  statementVerified: z.boolean().default(true),
  problemExplanation: z.string().min(1).max(600),
  possibleInterpretations: z.array(z.string().min(1).max(300)).max(8),
  clarificationQuestion: z.string().min(1).max(500),
  severity: findingSeveritySchema,
}) satisfies z.ZodType<RequirementAmbiguity>;

export const requirementEvidenceSchema = z.object({
  quote: z.string().min(1).max(600),
  source: z.literal('original_request'),
}) satisfies z.ZodType<RequirementEvidence>;

export const requirementContradictionSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(600),
  evidenceQuotes: z.array(z.string().min(1).max(600)).max(6),
  severity: findingSeveritySchema,
  resolutionNeeded: z.string().min(1).max(400),
}) satisfies z.ZodType<RequirementContradiction>;

export const riskOrConstraintSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  kind: z.enum(['risk', 'constraint']),
  description: z.string().min(1).max(600),
  severity: findingSeveritySchema,
  basis: discoveryBasisSchema,
  evidence: requirementEvidenceSchema.nullable(),
  mitigationSuggestion: z.string().max(400).nullable(),
}) satisfies z.ZodType<RiskOrConstraint>;

export const discoveredRequirementSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(600),
  category: z.string().min(1).max(120),
  requirementType: requirementTypeSchema,
  status: discoveryStatusSchema,
  basis: discoveryBasisSchema,
  evidence: requirementEvidenceSchema.nullable(),
  reasoning: z.string().min(1).max(600),
  importance: discoveryImportanceSchema,
  decisionNeeded: z.boolean(),
  dependencies: z.array(z.string().min(1).max(80)).max(15),
  suggestedApproach: z.string().max(400).nullable(),
  parentRequirementId: z.string().min(1).max(80).nullable().optional(),
  associatedAmbiguity: z.string().max(500).nullable().optional(),
  clarificationQuestion: z.string().max(500).nullable().optional(),
}) satisfies z.ZodType<DiscoveredRequirement>;

export const dependencyInsightSchema = z.object({
  fromId: z.string().min(1).max(80),
  toId: z.string().min(1).max(80),
  relationship: z.string().min(1).max(400),
  relationshipType: relationshipTypeSchema.optional(),
  isSuggested: z.boolean(),
}) satisfies z.ZodType<DependencyInsight>;

export const discoverySummarySchema = z.object({
  totalRequirements: z.number().int().min(0),
  confirmed: z.number().int().min(0),
  unclear: z.number().int().min(0),
  inferred: z.number().int().min(0).optional(),
  missing: z.number().int().min(0),
  ambiguities: z.number().int().min(0).optional(),
  contradictions: z.number().int().min(0).optional(),
  missingInformation: z.number().int().min(0).optional(),
}) satisfies z.ZodType<DiscoverySummary>;

export const requirementDiscoveryRequestSchema = z.object({
  originalRequest: z
    .string()
    .transform((val) => val.trim())
    .pipe(
      z
        .string()
        .min(PROJECT_REQUEST_MIN_LENGTH, {
          message: `Original request must be at least ${PROJECT_REQUEST_MIN_LENGTH} characters after trimming.`,
        })
        .max(PROJECT_REQUEST_MAX_LENGTH, {
          message: `Original request must not exceed ${PROJECT_REQUEST_MAX_LENGTH} characters.`,
        }),
    ),
  projectContext: projectContextSchema,
  analysisMode: analysisModeSchema,
}) satisfies z.ZodType<RequirementDiscoveryRequest>;

export const rawRequirementDiscoveryOutputSchema = z.object({
  projectScope: projectScopeSummarySchema.optional(),
  discoveredRequirements: z.array(discoveredRequirementSchema).max(40),
  importantDecisions: z.array(z.string().min(1).max(400)).max(20),
  missingInformation: z.array(missingInformationItemSchema).max(25).optional(),
  ambiguities: z.array(requirementAmbiguitySchema).max(25).optional(),
  dependencyInsights: z.array(dependencyInsightSchema).max(30),
  contradictions: z.array(requirementContradictionSchema).max(20).optional(),
  risksAndConstraints: z.array(riskOrConstraintSchema).max(25).optional(),
});

export const requirementDiscoveryMetaSchema = z.object({
  analysisMode: analysisModeSchema,
  provider: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  unverifiedEvidenceDowngrades: z.number().int().min(0),
  duplicatesRemoved: z.number().int().min(0),
  invalidDependenciesRemoved: z.number().int().min(0),
  circularDependenciesRemoved: z.number().int().min(0),
}) satisfies z.ZodType<RequirementDiscoveryMeta>;

export const requirementDiscoveryDataSchema = z.object({
  projectScope: projectScopeSummarySchema.optional(),
  discoveredRequirements: z.array(discoveredRequirementSchema),
  discoverySummary: discoverySummarySchema,
  importantDecisions: z.array(z.string()),
  missingInformation: z.array(missingInformationItemSchema).optional(),
  ambiguities: z.array(requirementAmbiguitySchema).optional(),
  dependencyInsights: z.array(dependencyInsightSchema),
  contradictions: z.array(requirementContradictionSchema).optional(),
  risksAndConstraints: z.array(riskOrConstraintSchema).optional(),
  discoveryWarnings: z.array(z.string()),
  meta: requirementDiscoveryMetaSchema,
}) satisfies z.ZodType<RequirementDiscoveryData>;

export const requirementDiscoveryResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: requirementDiscoveryDataSchema,
}) satisfies z.ZodType<RequirementDiscoveryResponse>;

