import type {
  AnalysisMode,
  ContextBasis,
  ContextualConsideration,
  ProjectContext,
  ProjectContextItem,
  ProjectObjective,
  ProjectUnderstandingData,
  ProjectUnderstandingMeta,
  ProjectUnderstandingRequest,
  ProjectUnderstandingResponse,
  ProjectUnknown,
  ProjectWorkflow,
} from '@briefready/shared-types';
import { z } from 'zod';

export const PROJECT_REQUEST_MIN_LENGTH = 10;
export const PROJECT_REQUEST_MAX_LENGTH = 15000;

export const analysisModeSchema = z.enum(['essential', 'deep']) satisfies z.ZodType<AnalysisMode>;

export const contextBasisSchema = z.enum([
  'explicit',
  'inferred',
  'unknown',
]) satisfies z.ZodType<ContextBasis>;

export const projectUnderstandingRequestSchema = z.object({
  projectRequest: z
    .string()
    .transform((val) => val.trim())
    .pipe(
      z
        .string()
        .min(PROJECT_REQUEST_MIN_LENGTH, {
          message: `Project request must be at least ${PROJECT_REQUEST_MIN_LENGTH} characters after trimming.`,
        })
        .max(PROJECT_REQUEST_MAX_LENGTH, {
          message: `Project request must not exceed ${PROJECT_REQUEST_MAX_LENGTH} characters.`,
        }),
    ),
  analysisMode: analysisModeSchema,
}) satisfies z.ZodType<ProjectUnderstandingRequest>;

export const projectContextItemSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(600).optional(),
  basis: contextBasisSchema,
  evidence: z.string().max(500).nullable(),
}) satisfies z.ZodType<ProjectContextItem>;

export const projectObjectiveSchema = z.object({
  description: z.string().min(1).max(600),
  problemAddressed: z.string().max(600).nullable(),
  intendedOutcome: z.string().max(600).nullable(),
  basis: contextBasisSchema,
  evidence: z.string().max(500).nullable(),
}) satisfies z.ZodType<ProjectObjective>;

export const projectWorkflowSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().min(1).max(600),
  actors: z.array(z.string().min(1).max(120)).max(15),
  input: z.string().max(400).nullable(),
  output: z.string().max(400).nullable(),
  basis: contextBasisSchema,
  evidence: z.string().max(500).nullable(),
}) satisfies z.ZodType<ProjectWorkflow>;

export const contextualConsiderationSchema = z.object({
  area: z.string().min(1).max(200),
  reason: z.string().min(1).max(600),
  basis: contextBasisSchema,
  evidence: z.string().max(500).nullable(),
}) satisfies z.ZodType<ContextualConsideration>;

export const projectUnknownSchema = z.object({
  topic: z.string().min(1).max(200),
  description: z.string().min(1).max(600),
}) satisfies z.ZodType<ProjectUnknown>;

export const projectContextSchema = z.object({
  projectTitle: z.string().min(1).max(200),
  projectType: z.string().min(1).max(150),
  domain: z.string().min(1).max(150),
  subdomain: z.string().max(150).nullable(),
  primaryObjective: projectObjectiveSchema,
  targetUsers: z.array(projectContextItemSchema).max(20),
  secondaryUsers: z.array(projectContextItemSchema).max(20),
  stakeholders: z.array(projectContextItemSchema).max(20),
  primaryWorkflows: z.array(projectWorkflowSchema).max(20),
  coreConcepts: z.array(projectContextItemSchema).max(30),
  projectCharacteristics: z.array(projectContextItemSchema).max(20),
  contextualConsiderations: z.array(contextualConsiderationSchema).max(25),
  unknowns: z.array(projectUnknownSchema).max(25),
}) satisfies z.ZodType<ProjectContext>;

export const projectUnderstandingMetaSchema = z.object({
  analysisMode: analysisModeSchema,
  provider: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  unverifiedEvidenceDowngrades: z.number().int().min(0),
}) satisfies z.ZodType<ProjectUnderstandingMeta>;

export const projectUnderstandingDataSchema = z.object({
  projectContext: projectContextSchema,
  meta: projectUnderstandingMetaSchema,
}) satisfies z.ZodType<ProjectUnderstandingData>;

export const projectUnderstandingResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: projectUnderstandingDataSchema,
}) satisfies z.ZodType<ProjectUnderstandingResponse>;
