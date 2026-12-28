import type {
  DependencyInsight,
  DiscoveredRequirement,
  MissingInformationItem,
  ProjectScopeSummary,
  RequirementAmbiguity,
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
  MissingInformationItem,
  ProjectContext,
  ProjectScopeSummary,
  RelationshipType,
  RequirementAmbiguity,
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
  projectScope?: ProjectScopeSummary;
  discoveredRequirements: DiscoveredRequirement[];
  importantDecisions: string[];
  missingInformation?: MissingInformationItem[];
  ambiguities?: RequirementAmbiguity[];
  dependencyInsights: DependencyInsight[];
  contradictions?: RequirementContradiction[];
  risksAndConstraints?: RiskOrConstraint[];
}
