import type { APIResponse } from './api.js';
import type {
  EvidenceVerificationStatus,
  VerificationAuditReport,
} from './evidence-verification.js';
import type { StructuredProjectBrief } from './project-brief.js';
import type { AnalysisMode, ProjectContext } from './project-understanding.js';
import type { RequirementDiscoveryData } from './requirement-discovery.js';
import type {
  RequirementPrioritisationReport,
  RequirementPriority,
} from './requirement-prioritisation.js';
import type {
  ApprovalStatus,
  RequirementRefinementReport,
} from './requirement-refinement.js';

export type DeliverableClassification =
  | 'established'
  | 'proposed'
  | 'unresolved'
  | 'out_of_scope';

export type DeliverableApprovalStatus =
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'needs_clarification'
  | 'out_of_scope';

export type DeliverableDeliveryStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'blocked';

export interface DeliverableCompletionCondition {
  id: string;
  statement: string;
  status: 'established' | 'proposed';
  requiresClientApproval: boolean;
}

export interface ProjectDeliverable {
  deliverableId: string;
  parentDeliverableId: string | null;
  title: string;
  description: string;
  category: string;
  classification: DeliverableClassification;
  relatedRequirementIds: string[];
  relatedAcceptanceCriteriaIds: string[];
  evidenceIds: string[];
  priority: RequirementPriority;
  deliveryStatus: DeliverableDeliveryStatus;
  evidenceStatus: EvidenceVerificationStatus;
  approvalStatus: DeliverableApprovalStatus;
  dependencies: string[];
  dependencyOrigin: Array<{
    targetDeliverableId: string;
    origin: 'explicit' | 'suggested';
  }>;
  assumptions: string[];
  exclusions: string[];
  completionConditions: DeliverableCompletionCondition[];
  clientApprovalRequired: boolean;
  rationale: string;
}

export interface DuplicateDeliverableCandidate {
  id: string;
  deliverableIdA: string;
  deliverableIdB: string;
  explanation: string;
  suggestedAction: 'consolidate' | 'keep_separate' | 'manual_review';
}

export type QuestionPriority = 'critical' | 'high' | 'medium' | 'low';

export type QuestionResponseStatus =
  | 'unanswered'
  | 'answered'
  | 'needs_follow_up'
  | 'rejected'
  | 'deferred';

export interface ClientClarificationQuestion {
  questionId: string;
  questionTitle: string;
  questionText: string;
  category: string;
  relatedRequirementIds: string[];
  relatedDeliverableIds: string[];
  originatingIssueIds: string[];
  priority: QuestionPriority;
  urgency: QuestionPriority;
  blocksImplementation: boolean;
  blockedRequirementIds: string[];
  impactIfUnanswered: string;
  suggestedAnswerOptions: string[];
  rationale: string;
  recommendedDecisionDeadline: string | null;
  responseStatus: QuestionResponseStatus;
  clientAnswer: string | null;
  answerDate: string | null;
  supportingNotes: string | null;
  approvalStatus: ApprovalStatus;
}

export interface DuplicateQuestionCandidate {
  id: string;
  questionIdA: string;
  questionIdB: string;
  similarityScore: number;
  explanation: string;
  suggestedAction: 'consolidate' | 'keep_separate' | 'manual_review';
}

export type DoDLevel = 'requirement' | 'deliverable' | 'project';

export type DoDCompletionStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'blocked'
  | 'waived'
  | 'needs_review';

export type DoDVerificationMethod =
  | 'Functional Testing'
  | 'Manual Review'
  | 'Automated Testing'
  | 'Integration Testing'
  | 'Security Review'
  | 'Performance Testing'
  | 'Accessibility Review'
  | 'Documentation Review'
  | 'Client Acceptance'
  | 'Deployment Verification';

export interface DefinitionOfDoneEntry {
  dodItemId: string;
  title: string;
  description: string;
  level: DoDLevel;
  relatedRequirementIds: string[];
  relatedDeliverableIds: string[];
  relatedAcceptanceCriteriaIds: string[];
  prerequisiteRequirementIds: string[];
  prerequisiteDeliverableIds: string[];
  category: string;
  verificationMethod: DoDVerificationMethod;
  evidenceRequired: string;
  priority: QuestionPriority;
  status: DoDCompletionStatus;
  approvalStatus: ApprovalStatus;
  requiresClientApproval: boolean;
  rationale: string;
}

export interface DeliveryTraceabilityRow {
  requirementId: string;
  requirementTitle: string;
  priority: RequirementPriority;
  evidenceIds: string[];
  acceptanceCriteriaIds: string[];
  deliverableIds: string[];
  questionIds: string[];
  dodItemIds: string[];
}

export interface DeliverableReviewState {
  approvalStatus?: DeliverableApprovalStatus;
  deliveryStatus?: DeliverableDeliveryStatus;
  editedTitle?: string;
  editedDescription?: string;
  rationale?: string;
  updatedAt: string;
}

export interface QuestionReviewState {
  editedTitle?: string;
  editedText?: string;
  responseStatus?: QuestionResponseStatus;
  clientAnswer?: string;
  answerDate?: string;
  supportingNotes?: string;
  approvalStatus?: ApprovalStatus;
  recommendedDecisionDeadline?: string | null;
  updatedAt: string;
}

export interface DoDReviewState {
  editedTitle?: string;
  editedDescription?: string;
  status?: DoDCompletionStatus;
  approvalStatus?: ApprovalStatus;
  waiverRationale?: string;
  decisionNote?: string;
  updatedAt: string;
}

export interface ProjectDeliverySummary {
  totalDeliverables: number;
  establishedDeliverables: number;
  proposedDeliverables: number;
  unresolvedDeliverables: number;
  outOfScopeDeliverables: number;
  totalQuestions: number;
  criticalQuestions: number;
  highQuestions: number;
  blockingQuestions: number;
  duplicateQuestionPairs: number;
  totalDoDItems: number;
  requirementLevelDoD: number;
  deliverableLevelDoD: number;
  projectLevelDoD: number;
}

export interface ProjectDeliveryReport {
  deliveryId: string;
  runId: string | null;
  sourceFingerprint: string;
  contextFingerprint: string;
  discoveryFingerprint: string;
  verificationFingerprint: string;
  refinementFingerprint: string;
  prioritisationFingerprint: string;
  briefFingerprint: string;
  deliverables: ProjectDeliverable[];
  duplicateDeliverables: DuplicateDeliverableCandidate[];
  questions: ClientClarificationQuestion[];
  duplicateQuestions: DuplicateQuestionCandidate[];
  definitionOfDone: DefinitionOfDoneEntry[];
  traceability: DeliveryTraceabilityRow[];
  summary: ProjectDeliverySummary;
  warnings: string[];
  meta: {
    analysisMode: AnalysisMode;
    provider: string;
    model: string;
    promptVersion: string;
    generatedAt: string;
    invalidReferencesRemoved: number;
    duplicatesFlagged: number;
  };
  isStale: boolean;
  staleReasons: string[];
  affectedGroups: Array<'deliverables' | 'questions' | 'dod'>;
}

export interface GenerateProjectDeliveryRequest {
  originalRequest: string;
  projectContext: ProjectContext;
  discoveryData: RequirementDiscoveryData;
  verificationReport: VerificationAuditReport;
  refinementReport: RequirementRefinementReport;
  prioritisationReport: RequirementPrioritisationReport;
  projectBrief: StructuredProjectBrief;
  analysisMode: AnalysisMode;
  runId?: string;
}

export type GenerateProjectDeliveryResponse = APIResponse<ProjectDeliveryReport>;
