import type { APIResponse } from './api.js';
import type { AnalysisMode, ProjectContext } from './project-understanding.js';

export type RequirementType =
  | 'functional'
  | 'non_functional'
  | 'constraint'
  | 'content'
  | 'integration'
  | 'operational'
  | 'responsibility';

export type DiscoveryStatus = 'confirmed' | 'unclear' | 'missing';

export type DiscoveryBasis = 'explicit' | 'inferred';

export type DiscoveryImportance = 'critical' | 'high' | 'medium' | 'low';

export type FindingSeverity = 'high' | 'medium' | 'low';

export type TwoStageStatus =
  | 'idle'
  | 'stage1_running'
  | 'stage1_complete'
  | 'stage2_running'
  | 'stage2_complete'
  | 'stage2_failed';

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
}

export interface DependencyInsight {
  fromId: string;
  toId: string;
  relationship: string;
  isSuggested: boolean;
}

export interface DiscoverySummary {
  totalRequirements: number;
  confirmed: number;
  unclear: number;
  missing: number;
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
  discoveredRequirements: DiscoveredRequirement[];
  discoverySummary: DiscoverySummary;
  importantDecisions: string[];
  dependencyInsights: DependencyInsight[];
  contradictions?: RequirementContradiction[];
  risksAndConstraints?: RiskOrConstraint[];
  discoveryWarnings: string[];
  meta: RequirementDiscoveryMeta;
}

export type RequirementDiscoveryResponse = APIResponse<RequirementDiscoveryData>;

