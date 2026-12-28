import type {
  PrioritiseRequirementsRequest,
  RequirementPrioritisationReport,
} from '@briefready/shared-types';
import { apiClient } from './api-client';

export interface RequirementPrioritisationClientService {
  prioritise(
    input: PrioritiseRequirementsRequest,
    signal?: AbortSignal,
  ): Promise<RequirementPrioritisationReport>;
}

export const liveRequirementPrioritisationService: RequirementPrioritisationClientService = {
  prioritise: (input, signal) => apiClient.prioritiseRequirements(input, signal),
};
