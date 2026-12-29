import type {
  GenerateProjectDeliveryRequest,
  ProjectDeliveryReport,
} from '@briefready/shared-types';
import { apiClient } from './api-client';

export interface ProjectDeliveryClientService {
  generate(
    input: GenerateProjectDeliveryRequest,
    signal?: AbortSignal,
  ): Promise<ProjectDeliveryReport>;
}

export const liveProjectDeliveryService: ProjectDeliveryClientService = {
  generate: (input, signal) => apiClient.generateProjectDelivery(input, signal),
};
