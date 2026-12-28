import type { APIResponse } from './api.js';
import type { AnalysisMode, ProjectContext } from './project-understanding.js';

export type RequirementType =
  | 'functional'
  | 'non_functional'
  | 'user_stakeholder'
  | 'business'
  | 'technical'
  | 'data'
  | 'constraint'
  | 'content'
  | 'integration'
  | 'operational'
  | 'security_privacy'
  | 'performance_scalability'
  | 'responsibility';

export type DiscoveryStatus = 'confirmed' | 'unclear' | 'inferred' | 'missing';

export type DiscoveryBasis = 'explicit' | 'inferred';

export type DiscoveryImportance = 'critical' | 'high' | 'medium' | 'low';

export type FindingSeverity = 'high' | 'medium' | 'low';

export type RelationshipType =
  | 'depends_on'
  | 'requires'
  | 'blocks'
  | 'conflicts_with'
  | 'supports';

export type TwoStageStatus =
  | 'idle'
  | 'stage1_running'
  | 'stage1_complete'
  | 'stage2_running'
  | 'stage2_complete'
  | 'stage2_failed';

export interface ProjectScopeSummary {
  problemStatement: string;
  expectedOutcome: string;
  targetUsersSummary: string;
  coreActivities: string[];
  explicitlyIncluded: string[];
  potentiallyOutOfScope: string[];
}

export interface MissingInformationItem {
  id: string;
  topic: string;
  whyItMatters: string;
  implementationImpact: string;
  clarificationQuestion: string;
  severity: FindingSeverity;
}

export interface RequirementAmbiguity {
  id: string;
  originalStatement: string;
  statementVerified: boolean;
  problemExplanation: string;
  possibleInterpretations: string[];
  clarificationQuestion: string;
  severity: FindingSeverity;
}

export interface RequirementEvidence {
  quote: string;
  source: 'original_request';
}

export interface RequirementContradiction {
  id: string;
  title: string;
  description: string;
  evidenceQuotes: string[];
  severity: FindingSeverity;
  resolutionNeeded: string;
}

export interface RiskOrConstraint {
  id: string;
  title: string;
  kind: 'risk' | 'constraint';
  description: string;
  severity: FindingSeverity;
  basis: DiscoveryBasis;
  evidence: RequirementEvidence | null;
  mitigationSuggestion: string | null;
}

export interface DiscoveredRequirement {
  id: string;
  title: string;
  description: string;
  category: string;
  requirementType: RequirementType;
  status: DiscoveryStatus;
  basis: DiscoveryBasis;
  evidence: RequirementEvidence | null;
  reasoning: string;
  importance: DiscoveryImportance;
  decisionNeeded: boolean;
  dependencies: string[];
  suggestedApproach: string | null;
  parentRequirementId?: string | null;
  associatedAmbiguity?: string | null;
  clarificationQuestion?: string | null;
}

export interface DependencyInsight {
  fromId: string;
  toId: string;
  relationship: string;
  relationshipType?: RelationshipType;
  isSuggested: boolean;
}

export interface DiscoverySummary {
  totalRequirements: number;
  confirmed: number;
  unclear: number;
  inferred?: number;
  missing: number;
  ambiguities?: number;
  contradictions?: number;
  missingInformation?: number;
}

export interface RequirementDiscoveryRequest {
  originalRequest: string;
  projectContext: ProjectContext;
  analysisMode: AnalysisMode;
}

export interface RequirementDiscoveryMeta {
  analysisMode: AnalysisMode;
  provider: string;
  model: string;
  promptVersion: string;
  unverifiedEvidenceDowngrades: number;
  duplicatesRemoved: number;
  invalidDependenciesRemoved: number;
  circularDependenciesRemoved: number;
}

export interface RequirementDiscoveryData {
  projectScope?: ProjectScopeSummary;
  discoveredRequirements: DiscoveredRequirement[];
  discoverySummary: DiscoverySummary;
  importantDecisions: string[];
  missingInformation?: MissingInformationItem[];
  ambiguities?: RequirementAmbiguity[];
  dependencyInsights: DependencyInsight[];
  contradictions?: RequirementContradiction[];
  risksAndConstraints?: RiskOrConstraint[];
  discoveryWarnings: string[];
  meta: RequirementDiscoveryMeta;
}

export type RequirementDiscoveryResponse = APIResponse<RequirementDiscoveryData>;

