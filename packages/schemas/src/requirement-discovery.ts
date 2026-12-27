import type {
  DependencyInsight,
  DiscoveredRequirement,
  DiscoveryBasis,
  DiscoveryImportance,
  DiscoveryStatus,
  DiscoverySummary,
  RequirementDiscoveryData,
  RequirementDiscoveryMeta,
  RequirementDiscoveryRequest,
  RequirementDiscoveryResponse,
  RequirementEvidence,
  RequirementType,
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
  'constraint',
  'content',
  'integration',
  'operational',
  'responsibility',
]) satisfies z.ZodType<RequirementType>;

export const discoveryStatusSchema = z.enum([
  'confirmed',
  'unclear',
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

export const requirementEvidenceSchema = z.object({
  quote: z.string().min(1).max(600),
  source: z.literal('original_request'),
}) satisfies z.ZodType<RequirementEvidence>;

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
}) satisfies z.ZodType<DiscoveredRequirement>;

export const dependencyInsightSchema = z.object({
  fromId: z.string().min(1).max(80),
  toId: z.string().min(1).max(80),
  relationship: z.string().min(1).max(400),
  isSuggested: z.boolean(),
}) satisfies z.ZodType<DependencyInsight>;

export const discoverySummarySchema = z.object({
  totalRequirements: z.number().int().min(0),
  confirmed: z.number().int().min(0),
  unclear: z.number().int().min(0),
  missing: z.number().int().min(0),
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
  discoveredRequirements: z.array(discoveredRequirementSchema).max(40),
  importantDecisions: z.array(z.string().min(1).max(400)).max(20),
  dependencyInsights: z.array(dependencyInsightSchema).max(30),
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
  discoveredRequirements: z.array(discoveredRequirementSchema),
  discoverySummary: discoverySummarySchema,
  importantDecisions: z.array(z.string()),
  dependencyInsights: z.array(dependencyInsightSchema),
  discoveryWarnings: z.array(z.string()),
  meta: requirementDiscoveryMetaSchema,
}) satisfies z.ZodType<RequirementDiscoveryData>;

export const requirementDiscoveryResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: requirementDiscoveryDataSchema,
}) satisfies z.ZodType<RequirementDiscoveryResponse>;

