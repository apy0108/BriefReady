import type {
  RequirementDiscoveryData,
  RequirementDiscoveryRequest,
} from '@briefready/shared-types';
import { apiClient } from './api-client';

export interface RequirementDiscoveryService {
  discover(
    input: RequirementDiscoveryRequest,
    signal?: AbortSignal,
  ): Promise<RequirementDiscoveryData>;
}

export const liveRequirementDiscoveryService: RequirementDiscoveryService = {
  discover: (input, signal) => apiClient.discoverRequirements(input, signal),
};
