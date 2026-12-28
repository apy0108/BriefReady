import type {
  DependencyInsight,
  DiscoveredRequirement,
  RequirementContradiction,
  RiskOrConstraint,
} from '@briefready/shared-types';

export type {
  AnalysisMode,
  DependencyInsight,
  DiscoveredRequirement,
  DiscoveryBasis,
  DiscoveryImportance,
  DiscoveryStatus,
  DiscoverySummary,
  FindingSeverity,
  ProjectContext,
  RequirementContradiction,
  RequirementDiscoveryData,
  RequirementDiscoveryMeta,
  RequirementDiscoveryRequest,
  RequirementDiscoveryResponse,
  RequirementEvidence,
  RequirementType,
  RiskOrConstraint,
} from '@briefready/shared-types';

export interface RawRequirementDiscoveryOutput {
  discoveredRequirements: DiscoveredRequirement[];
  importantDecisions: string[];
  dependencyInsights: DependencyInsight[];
  contradictions?: RequirementContradiction[];
  risksAndConstraints?: RiskOrConstraint[];
}
