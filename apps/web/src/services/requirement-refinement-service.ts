import type {
  RefineRequirementsRequest,
  RequirementRefinementReport,
} from '@briefready/shared-types';
import { apiClient } from './api-client';

export interface RequirementRefinementClientService {
  refine(
    input: RefineRequirementsRequest,
    signal?: AbortSignal,
  ): Promise<RequirementRefinementReport>;
}

export const liveRequirementRefinementService: RequirementRefinementClientService = {
  refine: (input, signal) => apiClient.refineRequirements(input, signal),
};
