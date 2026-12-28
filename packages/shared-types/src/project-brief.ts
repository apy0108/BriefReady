import type { APIResponse } from './api.js';
import type {
  EvidenceVerificationStatus,
  VerificationAuditReport,
} from './evidence-verification.js';
import type { AnalysisMode, ContextBasis, ProjectContext } from './project-understanding.js';
import type {
  DiscoveryStatus,
  RelationshipType,
  RequirementDiscoveryData,
} from './requirement-discovery.js';
import type {
  MoSCoWCategory,
  RequirementPrioritisationReport,
  RequirementPriority,
} from './requirement-prioritisation.js';
import type {
  ApprovalStatus,
  RequirementRefinementReport,
} from './requirement-refinement.js';

export type BriefApprovalStatus =
  | 'draft'
  | 'needs_review'
  | 'partially_approved'
  | 'approved'
  | 'stale';

export interface BriefTraceability {
  requirementIds: string[];
  evidenceIds: string[];
  sourceIds: string[];
  basis: 'explicit' | 'inferred' | 'mixed' | 'unknown';
}

export interface BriefBusinessObjective {
  id: string;
  title: string;
  description: string;
  businessValue: string;
  relatedRequirementIds: string[];
  evidenceBasis: ContextBasis;
  reviewStatus: 'confirmed' | 'needs_review';
}

export interface BriefScopeSection {
  inScope: Array<{ text: string; requirementIds: string[] }>;
  outOfScope: Array<{ text: string; basis: string }>;
  notYetDecided: Array<{ text: string; requirementIds: string[] }>;
}

export interface BriefRequirementEntry {
  requirementId: string;
  title: string;
  description: string;
  category: string;
  priority: RequirementPriority;
  moscow: MoSCoWCategory;
  evidenceClassification: DiscoveryStatus;
  verificationStatus: EvidenceVerificationStatus;
  approvalStatus: ApprovalStatus;
  dependencies: string[];
  acceptanceCriteria: Array<{
    statement: string;
    status: 'established' | 'proposed';
    requiresClientApproval: boolean;
  }>;
  evidenceIds: string[];
  sourceIds: string[];
}

export interface BriefStakeholderEntry {
  name: string;
  roleType: 'primary_user' | 'secondary_user' | 'stakeholder';
  responsibilities: string;
  basis: ContextBasis;
  evidence: string | null;
}

export interface BriefWorkflowEntry {
  name: string;
  actor: string;
  purpose: string;
  preconditions: string | null;
  mainSteps: string[];
  expectedOutcome: string | null;
  relatedRequirementIds: string[];
  unresolvedDecisions: string[];
  basis: ContextBasis;
}

export interface BriefTechnicalItem {
  area: string;
  value: string;
  status: 'specified' | 'undecided' | 'recommendation';
  basisNote: string;
}

export interface BriefDependencyEntry {
  id: string;
  sourceId: string;
  targetId: string;
  relationshipType: RelationshipType;
  origin: 'explicit' | 'suggested';
  explanation: string;
}

export interface BriefImplementationStage {
  order: number;
  stageName: string;
  objective: string;
  requirementIds: string[];
  prerequisites: string[];
  blockers: string[];
  clarificationsRequired: string[];
}

export interface BriefRiskEntry {
  id: string;
  title: string;
  description: string;
  severity: 'high' | 'medium' | 'low';
  mitigationSuggestion: string | null;
  relatedRequirementIds: string[];
  evidenceBasis: 'explicit' | 'inferred';
  reviewStatus: 'needs_review';
}

export interface BriefAcceptanceCriterion {
  id: string;
  requirementId: string;
  description: string;
  status: 'established' | 'proposed';
  requiresClientApproval: boolean;
  basisNote: string;
}

export interface BriefSectionEdit {
  title?: string;
  content?: string;
  note?: string;
  updatedAt: string;
}

export interface StructuredProjectBrief {
  briefId: string;
  runId: string | null;
  sourceFingerprint: string;
  contextFingerprint: string;
  discoveryFingerprint: string;
  verificationFingerprint: string;
  refinementFingerprint: string;
  prioritisationFingerprint: string;
  overview: {
    projectName: string;
    projectType: string;
    domain: string;
    description: string;
    primaryObjective: string;
    intendedOutcome: string | null;
    keyStakeholders: string[];
    primaryUsers: string[];
  };
  executiveSummary: {
    title: string;
    narrative: string;
    keyCapabilities: string[];
    importantUnresolvedDecisions: string[];
    traceability: BriefTraceability;
  };
  businessObjectives: BriefBusinessObjective[];
  scope: BriefScopeSection;
  functionalRequirements: BriefRequirementEntry[];
  nonFunctionalRequirements: BriefRequirementEntry[];
  usersAndStakeholders: BriefStakeholderEntry[];
  userWorkflows: BriefWorkflowEntry[];
  technicalConsiderations: BriefTechnicalItem[];
  dependenciesAndConstraints: {
    dependencies: BriefDependencyEntry[];
    constraints: string[];
    note: string;
  };
  implementationPlan: {
    stages: BriefImplementationStage[];
    note: string;
  };
  assumptionsAndDecisions: {
    confirmedInformation: string[];
    inferredAssumptions: string[];
    unresolvedDecisions: string[];
    recommendations: string[];
  };
  risksAndMitigations: BriefRiskEntry[];
  acceptanceCriteria: BriefAcceptanceCriterion[];
  summary: {
    sectionCount: number;
    totalRequirements: number;
    criticalAndHighCount: number;
    unresolvedDecisionsCount: number;
    itemsRequiringApproval: number;
  };
  warnings: string[];
  meta: {
    analysisMode: AnalysisMode;
    provider: string;
    model: string;
    promptVersion: string;
    generatedAt: string;
    invalidReferencesRemoved: number;
    duplicatesRemoved: number;
  };
  isStale: boolean;
  staleReasons: string[];
}

export interface GenerateProjectBriefRequest {
  originalRequest: string;
  projectContext: ProjectContext;
  discoveryData: RequirementDiscoveryData;
  verificationReport: VerificationAuditReport;
  refinementReport: RequirementRefinementReport;
  prioritisationReport: RequirementPrioritisationReport;
  approvalOverrides?: Record<string, ApprovalStatus>;
  analysisMode: AnalysisMode;
  runId?: string;
}

export type GenerateProjectBriefResponse = APIResponse<StructuredProjectBrief>;
