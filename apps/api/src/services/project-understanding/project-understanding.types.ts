export type {
  AnalysisMode,
  ContextBasis,
  ContextualConsideration,
  ProjectContext,
  ProjectContextItem,
  ProjectObjective,
  ProjectUnderstandingData,
  ProjectUnderstandingMeta,
  ProjectUnderstandingRequest,
  ProjectUnderstandingResponse,
  ProjectUnknown,
  ProjectWorkflow,
} from '@briefready/shared-types';

export interface NormalizedProjectInput {
  rawRequest: string;
  normalizedRequest: string;
  analysisMode: 'essential' | 'deep';
}
