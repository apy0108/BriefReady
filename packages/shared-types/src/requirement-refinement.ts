import type { APIResponse } from './api.js';
import type {
  EvidenceVerificationStatus,
  VerificationAuditReport,
} from './evidence-verification.js';
import type { AnalysisMode, ProjectContext } from './project-understanding.js';
import type {
  DiscoveryStatus,
  RequirementDiscoveryData,
  RequirementType,
} from './requirement-discovery.js';

export type RefinementStatus =
  | 'unchanged'
  | 'refined'
  | 'needs_clarification'
  | 'needs_review'
  | 'proposed_decomposition'
  | 'potential_duplicate';

export type AtomicityStatus = 'atomic' | 'compound' | 'decomposed_child' | 'not_assessable';

export type ApprovalStatus =
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'needs_client_clarification';

export type DuplicateReviewAction =
  | 'keep_separate'
  | 'merge_proposal'
  | 'not_duplicate'
  | 'needs_review';

export type QualityDimensionKey =
  | 'clarity'
  | 'completeness'
  | 'consistency'
  | 'testability'
  | 'feasibility'
  | 'traceability'
  | 'atomicity'
  | 'unambiguity';

export interface QualityDimensionScore {
  /** 0 = Not assessable, 1 = Poor, 2 = Needs improvement, 3 = Acceptable, 4 = Good, 5 = Excellent */
  score: 0 | 1 | 2 | 3 | 4 | 5;
  explanation: string;
}

export interface RequirementQualityAssessment {
  clarity: QualityDimensionScore;
  completeness: QualityDimensionScore;
  consistency: QualityDimensionScore;
  testability: QualityDimensionScore;
  feasibility: QualityDimensionScore;
  traceability: QualityDimensionScore;
  atomicity: QualityDimensionScore;
  unambiguity: QualityDimensionScore;
}

export interface QualityIssue {
  code:
    | 'VAGUE_WORDING'
    | 'UNMEASURABLE'
    | 'COMPOUND'
    | 'MISSING_CONDITIONS'
    | 'CONFLICTING'
    | 'INCOMPLETE'
    | 'UNTESTABLE';
  message: string;
}

export interface ProposedAcceptanceCriterion {
  id: string;
  statement: string;
  status: 'established' | 'proposed';
  requiresClientApproval: boolean;
  basisNote: string;
}

export interface DuplicateCandidate {
  id: string;
  requirementIdA: string;
  requirementIdB: string;
  overlapExplanation: string;
  scopeComparison: string;
  suggestedAction: 'merge' | 'retain_separately' | 'manual_review';
  detectionMethod: 'deterministic_exact' | 'ai_semantic';
}

export interface RefinementConflict {
  id: string;
  relatedRequirementIds: string[];
  description: string;
  supportingEvidence: string[];
  potentialInterpretations: string[];
  clarificationQuestion: string;
}

export interface RefinedRequirement {
  id: string;
  originalRequirementId: string;
  title: string;
  refinedTitle: string;
  originalDescription: string;
  refinedDescription: string;
  requirementCategory: string;
  requirementType: RequirementType;
  additionalDimensions: RequirementType[];
  originalClassification: DiscoveryStatus;
  refinementStatus: RefinementStatus;
  evidenceStatus: EvidenceVerificationStatus;
  qualityAssessment: RequirementQualityAssessment;
  qualityIssues: QualityIssue[];
  atomicityStatus: AtomicityStatus;
  parentRequirementId: string | null;
  duplicateCandidates: string[];
  dependencies: string[];
  clarificationNeeded: boolean;
  clarificationQuestion: string | null;
  clarificationWhyItMatters: string | null;
  implementationImpact: string | null;
  proposedAcceptanceCriteria: ProposedAcceptanceCriterion[];
  evidenceIds: string[];
  sourceIds: string[];
  refinementRationale: string;
  requiresClientApproval: boolean;
}

export interface QualityDashboardAverages {
  clarity: number | null;
  completeness: number | null;
  consistency: number | null;
  testability: number | null;
  feasibility: number | null;
  traceability: number | null;
}

export interface RefinementSummary {
  totalAssessed: number;
  needingRefinement: number;
  readyForReview: number;
  potentialDuplicates: number;
  compoundRequirements: number;
  requiringClarification: number;
  withAcceptanceCriteria: number;
  conflictsDetected: number;
  qualityAverages: QualityDashboardAverages;
}

export interface RefinementMeta {
  analysisMode: AnalysisMode;
  provider: string;
  model: string;
  promptVersion: string;
  refinedAt: string;
  invalidIdsRemoved: number;
  deterministicDuplicatesAdded: number;
}

export interface RequirementRefinementReport {
  runId: string | null;
  sourceFingerprint: string;
  verificationFingerprint: string;
  refinedRequirements: RefinedRequirement[];
  duplicateCandidates: DuplicateCandidate[];
  conflicts: RefinementConflict[];
  summary: RefinementSummary;
  warnings: string[];
  meta: RefinementMeta;
  isStale: boolean;
}

export interface RefineRequirementsRequest {
  originalRequest: string;
  projectContext: ProjectContext;
  discoveryData: RequirementDiscoveryData;
  verificationReport: VerificationAuditReport;
  analysisMode: AnalysisMode;
  runId?: string;
}

export type RefineRequirementsResponse = APIResponse<RequirementRefinementReport>;
