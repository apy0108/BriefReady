import type { APIResponse } from './api.js';
import type { ProjectContext } from './project-understanding.js';
import type { DiscoveryStatus, RequirementDiscoveryData } from './requirement-discovery.js';

export type EvidenceSourceType =
  | 'original_client_request'
  | 'phase3_project_context'
  | 'phase4_requirement_discovery'
  | 'user_clarification_note';

export type EvidenceVerificationStatus =
  | 'VERIFIED'
  | 'PARTIALLY_VERIFIED'
  | 'UNVERIFIED'
  | 'NEEDS_REVIEW'
  | 'INVALID';

export type EvidenceRelationship =
  | 'directly_supports'
  | 'partially_supports'
  | 'contextually_supports'
  | 'does_not_support'
  | 'no_evidence_available';

export type VerificationIssueType =
  | 'INVALID_QUOTATION'
  | 'MISSING_EVIDENCE'
  | 'INVALID_SOURCE_REFERENCE'
  | 'INVALID_SOURCE_POSITION'
  | 'UNSUPPORTED_CONFIRMED_CLAIM'
  | 'UNSUPPORTED_UNCLEAR_CLAIM'
  | 'CLASSIFICATION_MISMATCH'
  | 'DUPLICATE_EVIDENCE'
  | 'CONTRADICTORY_EVIDENCE'
  | 'INVALID_REQUIREMENT_REFERENCE';

export type IssueSeverity = 'critical' | 'high' | 'medium' | 'low';

export type UserReviewDecision = 'reviewed' | 'accepted_as_inference' | 'requires_clarification';

export interface EvidenceSource {
  sourceId: string;
  sourceType: EvidenceSourceType;
  label: string;
  content?: string;
  fingerprint: string;
  createdAt?: string;
  provenance: 'client_original' | 'ai_interpretation' | 'user_note';
  immutable: boolean;
}

export interface EvidenceOccurrence {
  startOffset: number;
  endOffset: number;
}

export interface EvidenceRecord {
  evidenceId: string;
  sourceId: string;
  exactQuote: string;
  startOffset: number;
  endOffset: number;
  occurrenceCount: number;
  otherOccurrences: EvidenceOccurrence[];
  evidenceType: 'explicit_quote' | 'unclear_quote' | 'trigger_quote';
  requirementIds: string[];
  verificationStatus: EvidenceVerificationStatus;
}

export interface VerificationIssue {
  issueId: string;
  issueType: VerificationIssueType;
  severity: IssueSeverity;
  requirementId: string | null;
  evidenceId: string | null;
  sourceId: string | null;
  message: string;
  recommendedAction: string;
}

export interface RequirementAuditRecord {
  requirementId: string;
  requirementTitle: string;
  originalClassification: DiscoveryStatus;
  finalClassification: DiscoveryStatus;
  evidenceIds: string[];
  sourceIds: string[];
  evidenceRelationship: EvidenceRelationship;
  verificationStatus: EvidenceVerificationStatus;
  issueIds: string[];
  explanation: string;
  verifiedAt: string;
}

export interface VerificationSummary {
  totalRequirementsChecked: number;
  verified: number;
  partiallyVerified: number;
  unverified: number;
  needsReview: number;
  invalid: number;
  classificationInconsistencies: number;
  unsupportedQuotations: number;
  missingEvidenceReferences: number;
  invalidSourcePositions: number;
  duplicateEvidenceCount: number;
  contradictoryEvidenceCount: number;
  overallStatus: EvidenceVerificationStatus;
}

export interface VerificationAuditReport {
  runId: string | null;
  sourceFingerprint: string;
  verifiedAt: string;
  sources: EvidenceSource[];
  evidenceRecords: EvidenceRecord[];
  requirementAudits: RequirementAuditRecord[];
  issues: VerificationIssue[];
  summary: VerificationSummary;
  isStale: boolean;
}

export interface ExternalEvidenceClaim {
  requirementId: string;
  sourceId: string;
  quote: string;
  startOffset?: number;
  endOffset?: number;
}

export interface VerifyEvidenceRequest {
  originalRequest: string;
  projectContext: ProjectContext;
  discoveryData: RequirementDiscoveryData;
  runId?: string;
  userNotes?: string;
  evidenceClaims?: ExternalEvidenceClaim[];
}

export type VerifyEvidenceResponse = APIResponse<VerificationAuditReport>;
