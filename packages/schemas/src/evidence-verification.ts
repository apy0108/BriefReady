import type {
  EvidenceOccurrence,
  EvidenceRecord,
  EvidenceRelationship,
  EvidenceSource,
  EvidenceSourceType,
  EvidenceVerificationStatus,
  ExternalEvidenceClaim,
  IssueSeverity,
  RequirementAuditRecord,
  UserReviewDecision,
  VerificationAuditReport,
  VerificationIssue,
  VerificationIssueType,
  VerificationSummary,
  VerifyEvidenceRequest,
  VerifyEvidenceResponse,
} from '@briefready/shared-types';
import { z } from 'zod';
import { PROJECT_REQUEST_MAX_LENGTH, projectContextSchema } from './project-understanding.js';
import { discoveryStatusSchema, requirementDiscoveryDataSchema } from './requirement-discovery.js';

export const evidenceSourceTypeSchema = z.enum([
  'original_client_request',
  'phase3_project_context',
  'phase4_requirement_discovery',
  'user_clarification_note',
]) satisfies z.ZodType<EvidenceSourceType>;

export const evidenceVerificationStatusSchema = z.enum([
  'VERIFIED',
  'PARTIALLY_VERIFIED',
  'UNVERIFIED',
  'NEEDS_REVIEW',
  'INVALID',
]) satisfies z.ZodType<EvidenceVerificationStatus>;

export const evidenceRelationshipSchema = z.enum([
  'directly_supports',
  'partially_supports',
  'contextually_supports',
  'does_not_support',
  'no_evidence_available',
]) satisfies z.ZodType<EvidenceRelationship>;

export const verificationIssueTypeSchema = z.enum([
  'INVALID_QUOTATION',
  'MISSING_EVIDENCE',
  'INVALID_SOURCE_REFERENCE',
  'INVALID_SOURCE_POSITION',
  'UNSUPPORTED_CONFIRMED_CLAIM',
  'UNSUPPORTED_UNCLEAR_CLAIM',
  'CLASSIFICATION_MISMATCH',
  'DUPLICATE_EVIDENCE',
  'CONTRADICTORY_EVIDENCE',
  'INVALID_REQUIREMENT_REFERENCE',
]) satisfies z.ZodType<VerificationIssueType>;

export const issueSeveritySchema = z.enum([
  'critical',
  'high',
  'medium',
  'low',
]) satisfies z.ZodType<IssueSeverity>;

export const userReviewDecisionSchema = z.enum([
  'reviewed',
  'accepted_as_inference',
  'requires_clarification',
]) satisfies z.ZodType<UserReviewDecision>;

export const evidenceSourceSchema = z.object({
  sourceId: z.string().min(1).max(40),
  sourceType: evidenceSourceTypeSchema,
  label: z.string().min(1).max(200),
  content: z.string().max(PROJECT_REQUEST_MAX_LENGTH).optional(),
  fingerprint: z.string().min(1).max(120),
  createdAt: z.string().optional(),
  provenance: z.enum(['client_original', 'ai_interpretation', 'user_note']),
  immutable: z.boolean(),
}) satisfies z.ZodType<EvidenceSource>;

export const evidenceOccurrenceSchema = z.object({
  startOffset: z.number().int().min(0),
  endOffset: z.number().int().min(0),
}) satisfies z.ZodType<EvidenceOccurrence>;

export const evidenceRecordSchema = z.object({
  evidenceId: z.string().min(1).max(40),
  sourceId: z.string().min(1).max(40),
  exactQuote: z.string().min(1).max(1000),
  startOffset: z.number().int().min(0),
  endOffset: z.number().int().min(0),
  occurrenceCount: z.number().int().min(1),
  otherOccurrences: z.array(evidenceOccurrenceSchema),
  evidenceType: z.enum(['explicit_quote', 'unclear_quote', 'trigger_quote']),
  requirementIds: z.array(z.string().min(1).max(80)),
  verificationStatus: evidenceVerificationStatusSchema,
}) satisfies z.ZodType<EvidenceRecord>;

export const verificationIssueSchema = z.object({
  issueId: z.string().min(1).max(40),
  issueType: verificationIssueTypeSchema,
  severity: issueSeveritySchema,
  requirementId: z.string().min(1).max(80).nullable(),
  evidenceId: z.string().min(1).max(40).nullable(),
  sourceId: z.string().min(1).max(40).nullable(),
  message: z.string().min(1).max(600),
  recommendedAction: z.string().min(1).max(400),
}) satisfies z.ZodType<VerificationIssue>;

export const requirementAuditRecordSchema = z.object({
  requirementId: z.string().min(1).max(80),
  requirementTitle: z.string().min(1).max(200),
  originalClassification: discoveryStatusSchema,
  finalClassification: discoveryStatusSchema,
  evidenceIds: z.array(z.string().min(1).max(40)),
  sourceIds: z.array(z.string().min(1).max(40)),
  evidenceRelationship: evidenceRelationshipSchema,
  verificationStatus: evidenceVerificationStatusSchema,
  issueIds: z.array(z.string().min(1).max(40)),
  explanation: z.string().min(1).max(800),
  verifiedAt: z.string().min(1),
}) satisfies z.ZodType<RequirementAuditRecord>;

export const verificationSummarySchema = z.object({
  totalRequirementsChecked: z.number().int().min(0),
  verified: z.number().int().min(0),
  partiallyVerified: z.number().int().min(0),
  unverified: z.number().int().min(0),
  needsReview: z.number().int().min(0),
  invalid: z.number().int().min(0),
  classificationInconsistencies: z.number().int().min(0),
  unsupportedQuotations: z.number().int().min(0),
  missingEvidenceReferences: z.number().int().min(0),
  invalidSourcePositions: z.number().int().min(0),
  duplicateEvidenceCount: z.number().int().min(0),
  contradictoryEvidenceCount: z.number().int().min(0),
  overallStatus: evidenceVerificationStatusSchema,
}) satisfies z.ZodType<VerificationSummary>;

export const verificationAuditReportSchema = z.object({
  runId: z.string().min(1).max(100).nullable(),
  sourceFingerprint: z.string().min(1).max(120),
  verifiedAt: z.string().min(1),
  sources: z.array(evidenceSourceSchema),
  evidenceRecords: z.array(evidenceRecordSchema),
  requirementAudits: z.array(requirementAuditRecordSchema),
  issues: z.array(verificationIssueSchema),
  summary: verificationSummarySchema,
  isStale: z.boolean(),
}) satisfies z.ZodType<VerificationAuditReport>;

export const externalEvidenceClaimSchema = z.object({
  requirementId: z.string().min(1).max(80),
  sourceId: z.string().min(1).max(40),
  quote: z.string().max(1000),
  startOffset: z.number().int().optional(),
  endOffset: z.number().int().optional(),
}) satisfies z.ZodType<ExternalEvidenceClaim>;

export const verifyEvidenceRequestSchema = z.object({
  originalRequest: z.string().min(1, { message: 'Original client request is required.' }).max(PROJECT_REQUEST_MAX_LENGTH),
  projectContext: projectContextSchema,
  discoveryData: requirementDiscoveryDataSchema,
  runId: z.string().min(1).max(100).optional(),
  userNotes: z.string().max(5000).optional(),
  evidenceClaims: z.array(externalEvidenceClaimSchema).max(60).optional(),
}) satisfies z.ZodType<VerifyEvidenceRequest>;

export const verifyEvidenceResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().min(1),
  data: verificationAuditReportSchema,
}) satisfies z.ZodType<VerifyEvidenceResponse>;
