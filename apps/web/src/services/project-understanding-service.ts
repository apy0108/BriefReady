import type {
  ProjectUnderstandingData,
  ProjectUnderstandingRequest,
} from '@briefready/shared-types';
import { apiClient } from './api-client';

export interface ProjectUnderstandingService {
  understand(
    input: ProjectUnderstandingRequest,
    signal?: AbortSignal,
  ): Promise<ProjectUnderstandingData>;
}

export const liveProjectUnderstandingService: ProjectUnderstandingService = {
  understand: (input, signal) => apiClient.understandProject(input, signal),
};
