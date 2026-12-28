import type { VerificationAuditReport, VerifyEvidenceRequest } from '@briefready/shared-types';
import { apiClient } from './api-client';

export interface EvidenceVerificationClientService {
  verify(input: VerifyEvidenceRequest, signal?: AbortSignal): Promise<VerificationAuditReport>;
}

export const liveEvidenceVerificationService: EvidenceVerificationClientService = {
  verify: (input, signal) => apiClient.verifyEvidence(input, signal),
};
