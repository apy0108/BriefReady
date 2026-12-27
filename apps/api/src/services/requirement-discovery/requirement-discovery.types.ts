import type { DependencyInsight, DiscoveredRequirement } from '@briefready/shared-types';

export type {
  AnalysisMode,
  DependencyInsight,
  DiscoveredRequirement,
  DiscoveryBasis,
  DiscoveryImportance,
  DiscoveryStatus,
  DiscoverySummary,
  ProjectContext,
  RequirementDiscoveryData,
  RequirementDiscoveryMeta,
  RequirementDiscoveryRequest,
  RequirementDiscoveryResponse,
  RequirementEvidence,
  RequirementType,
} from '@briefready/shared-types';

export interface RawRequirementDiscoveryOutput {
  discoveredRequirements: DiscoveredRequirement[];
  importantDecisions: string[];
  dependencyInsights: DependencyInsight[];
}
