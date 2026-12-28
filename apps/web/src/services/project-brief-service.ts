import type {
  GenerateProjectBriefRequest,
  StructuredProjectBrief,
} from '@briefready/shared-types';
import { apiClient } from './api-client';

export interface ProjectBriefClientService {
  generate(
    input: GenerateProjectBriefRequest,
    signal?: AbortSignal,
  ): Promise<StructuredProjectBrief>;
}

export const liveProjectBriefService: ProjectBriefClientService = {
  generate: (input, signal) => apiClient.generateProjectBrief(input, signal),
};
