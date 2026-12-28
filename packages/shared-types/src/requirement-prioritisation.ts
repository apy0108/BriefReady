import type { APIResponse } from './api.js';
import type {
  EvidenceVerificationStatus,
  VerificationAuditReport,
} from './evidence-verification.js';
import type { AnalysisMode, ProjectContext } from './project-understanding.js';
import type {
  RelationshipType,
  RequirementDiscoveryData,
} from './requirement-discovery.js';
import type { RequirementRefinementReport } from './requirement-refinement.js';

export type RequirementPriority = 'critical' | 'high' | 'medium' | 'low' | 'deferred';

export type MoSCoWCategory = 'must_have' | 'should_have' | 'could_have' | 'wont_have_for_now';

export type ImplementationEffort = 'small' | 'medium' | 'large' | 'extra_large' | 'unknown';

export type DependencyApprovalStatus = 'pending' | 'accepted' | 'rejected' | 'needs_clarification';

export type PriorityApprovalStatus = 'pending' | 'accepted' | 'overridden' | 'deferred';

export type DependencyValidationIssueType =
  | 'CIRCULAR_DEPENDENCY'
  | 'SELF_DEPENDENCY'
  | 'INVALID_REQUIREMENT_REFERENCE'
  | 'DUPLICATE_EDGE'
  | 'CONTRADICTORY_RELATIONSHIP'
  | 'STALE_OR_INVALID_REQUIREMENT';

export interface PriorityDimension {
  /** null = Not assessable (never silently treated as zero). */
  score: 1 | 2 | 3 | 4 | 5 | null;
  explanation: string;
}

export interface PriorityAssessment {
  requirementId: string;
  title: string;
  businessValue: PriorityDimension;
  userImpact: PriorityDimension;
  risk: PriorityDimension;
  urgency: PriorityDimension;
  effort: ImplementationEffort;
  effortExplanation: string;
  /** Weighted deterministic score in [1.00, 5.00], or null if no dimensions assessable. */
  priorityScore: number | null;
  /** AI-assisted score explanation (decision-support estimate, not objective fact). */
  scoreBreakdown: string;
  priority: RequirementPriority;
  priorityRationale: string;
  moscow: MoSCoWCategory;
  moscowRationale: string;
  evidenceConfidence: EvidenceVerificationStatus;
  clarificationRequired: boolean;
  recommendedStage: string;
  stageRationale: string;
  isBlocked: boolean;
  isIndependent: boolean;
}

export interface DependencyRelationship {
  id: string;
  sourceId: string;
  targetId: string;
  relationshipType: RelationshipType;
  explanation: string;
  evidenceBasis: string;
  confidence: 'high' | 'medium' | 'low';
  origin: 'explicit' | 'suggested';
  requiresHumanConfirmation: boolean;
}

export interface DependencyValidationIssue {
  id: string;
  issueType: DependencyValidationIssueType;
  severity: 'critical' | 'high' | 'medium' | 'low';
  affectedRequirementIds: string[];
  message: string;
  recommendedAction: string;
}

export interface DependencyGraphNode {
  requirementId: string;
  title: string;
  priority: RequirementPriority;
  evidenceConfidence: EvidenceVerificationStatus;
  isBlocked: boolean;
  isIndependent: boolean;
  inCycle: boolean;
  incomingCount: number;
  outgoingCount: number;
}

export interface DependencyGraph {
  nodes: DependencyGraphNode[];
  edges: DependencyRelationship[];
  cycles: string[][];
  validationIssues: DependencyValidationIssue[];
}

export interface ImplementationSequenceItem {
  requirementId: string;
  title: string;
  priority: RequirementPriority;
  effort: ImplementationEffort;
  stageName: string;
  reason: string;
  prerequisites: string[];
  enables: string[];
  isBlocked: boolean;
  clarificationRequired: boolean;
}

export interface ImplementationStage {
  order: number;
  stageName: string;
  description: string;
  items: ImplementationSequenceItem[];
}

export interface ImplementationSequence {
  stages: ImplementationStage[];
  orderedRequirementIds: string[];
  note: string;
}

export interface BlockedRequirement {
  requirementId: string;
  title: string;
  blockingRequirementIds: string[];
  reason: string;
  suggestedResolution: string;
}

export interface IndependentRequirement {
  requirementId: string;
  title: string;
  reason: string;
}

export interface WhatIfScenario {
  requirementId: string;
  temporaryPriority?: RequirementPriority;
  postponed?: boolean;
}

export interface PriorityApproval {
  requirementId: string;
  status: PriorityApprovalStatus;
  selectedPriority?: RequirementPriority;
  selectedMoSCoW?: MoSCoWCategory;
  rationale?: string;
  updatedAt: string;
}

export interface DependencyApproval {
  dependencyId: string;
  status: DependencyApprovalStatus;
  rationale?: string;
  updatedAt: string;
}

export interface PrioritisationSummary {
  totalRequirements: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  deferred: number;
  needsReview: number;
  blocked: number;
  independent: number;
  cyclesDetected: number;
  validationIssues: number;
}

export interface PrioritisationMeta {
  analysisMode: AnalysisMode;
  provider: string;
  model: string;
  promptVersion: string;
  generatedAt: string;
  weightsUsed: {
    businessValue: number;
    userImpact: number;
    risk: number;
    urgency: number;
  };
  invalidIdsRemoved: number;
  duplicatesRemoved: number;
}

export interface RequirementPrioritisationReport {
  runId: string | null;
  sourceFingerprint: string;
  verificationFingerprint: string;
  refinementFingerprint: string;
  assessments: PriorityAssessment[];
  dependencyGraph: DependencyGraph;
  implementationSequence: ImplementationSequence;
  blockedRequirements: BlockedRequirement[];
  independentRequirements: IndependentRequirement[];
  summary: PrioritisationSummary;
  warnings: string[];
  meta: PrioritisationMeta;
  isStale: boolean;
}

export interface PrioritiseRequirementsRequest {
  originalRequest: string;
  projectContext: ProjectContext;
  discoveryData: RequirementDiscoveryData;
  verificationReport: VerificationAuditReport;
  refinementReport: RequirementRefinementReport;
  analysisMode: AnalysisMode;
  runId?: string;
}

export type PrioritiseRequirementsResponse = APIResponse<RequirementPrioritisationReport>;
