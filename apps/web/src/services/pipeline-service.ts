import type {
  PipelineJob,
  ResumePipelineJobRequest,
  StartPipelineJobRequest,
} from '@briefready/shared-types';
import { apiClient } from './api-client';

export interface PipelineClientService {
  start(input: StartPipelineJobRequest, signal?: AbortSignal): Promise<PipelineJob>;
  get(jobId: string, signal?: AbortSignal): Promise<PipelineJob>;
  resume(
    jobId: string,
    input: ResumePipelineJobRequest,
    signal?: AbortSignal,
  ): Promise<PipelineJob>;
}

export const livePipelineService: PipelineClientService = {
  start: (input, signal) => apiClient.startPipelineJob(input, signal),
  get: (jobId, signal) => apiClient.getPipelineJob(jobId, signal),
  resume: (jobId, input, signal) => apiClient.resumePipelineJob(jobId, input, signal),
};
