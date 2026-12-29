import {
  apiErrorResponseSchema,
  generateProjectBriefResponseSchema,
  generateProjectDeliveryResponseSchema,
  getPipelineJobResponseSchema,
  healthResponseSchema,
  prioritiseRequirementsResponseSchema,
  projectUnderstandingResponseSchema,
  refineRequirementsResponseSchema,
  requirementDiscoveryResponseSchema,
  resumePipelineJobResponseSchema,
  startPipelineJobResponseSchema,
  verifyEvidenceResponseSchema,
} from '@briefready/schemas';
import type {
  GenerateProjectBriefRequest,
  GenerateProjectDeliveryRequest,
  PipelineJob,
  PrioritiseRequirementsRequest,
  ProjectDeliveryReport,
  ProjectUnderstandingData,
  ProjectUnderstandingRequest,
  RefineRequirementsRequest,
  RequirementDiscoveryData,
  RequirementDiscoveryRequest,
  RequirementPrioritisationReport,
  RequirementRefinementReport,
  ResumePipelineJobRequest,
  StartPipelineJobRequest,
  StructuredProjectBrief,
  VerificationAuditReport,
  VerifyEvidenceRequest,
} from '@briefready/shared-types';
import { normalizeBaseUrl } from '@briefready/shared-utils';
import type { HealthCheckResult } from '@/types/api';

const DEFAULT_API_BASE_URL = 'http://localhost:8787';
// Intentionally longer than the backend defaults (20s Stage 1, 120s Stage 2) so the client
// receives the backend's structured 503/429/504 error response instead of aborting first.
export const DEFAULT_FRONTEND_REQUEST_TIMEOUT_MS = 28_000;
export const DEFAULT_DEEP_ANALYSIS_TIMEOUT_MS = 130_000;

export interface ApiClientOptions {
  baseUrl?: string;
  requestTimeoutMs?: number;
  deepRequestTimeoutMs?: number;
  fetchFn?: typeof fetch;
}

export class ApiClientError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(message: string, code: string, statusCode: number) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  const candidate =
    typeof configured === 'string' && configured.trim().length > 0
      ? configured
      : DEFAULT_API_BASE_URL;
  return normalizeBaseUrl(candidate);
}

function getFriendlyErrorMessage(code: string, statusCode: number, fallback: string): string {
  if (code === 'LLM_NOT_CONFIGURED') {
    return fallback;
  }
  if (code === 'LLM_NETWORK_ERROR') {
    return 'Unable to reach the AI analysis service due to a network or runtime error. Please try again.';
  }
  if (code === 'LLM_AUTH_ERROR' || statusCode === 401 || statusCode === 403) {
    return 'AI service authentication or permission error. Please check the backend configuration.';
  }
  if (code === 'LLM_RATE_LIMITED' || statusCode === 429) {
    return 'API request limit reached. Please try again later.';
  }
  if (code === 'LLM_UNAVAILABLE' || statusCode === 503) {
    return 'Gemini is temporarily experiencing high demand. Please try again shortly.';
  }
  if (code === 'LLM_TIMEOUT' || code === 'LLM_UPSTREAM_TIMEOUT' || statusCode === 504) {
    return 'The analysis request exceeded its time limit.';
  }
  if (code === 'LLM_BAD_GATEWAY') {
    return 'Upstream AI gateway error. Please try again shortly.';
  }
  if (code === 'LLM_INCOMPLETE_RESPONSE') {
    return 'The AI response was incomplete. Please try again.';
  }
  if (code === 'LLM_BLOCKED_RESPONSE') {
    return 'The request could not be processed by the AI service.';
  }
  if (code === 'LLM_INVALID_JSON') {
    return 'The AI returned an invalid structured response.';
  }
  if (code === 'LLM_SCHEMA_VALIDATION_ERROR') {
    return 'The AI response did not match the expected data structure.';
  }
  return fallback;
}

export function createApiClient(options: ApiClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? getApiBaseUrl());
  const requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_FRONTEND_REQUEST_TIMEOUT_MS;
  const deepRequestTimeoutMs = options.deepRequestTimeoutMs ?? DEFAULT_DEEP_ANALYSIS_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  async function checkHealth(signal?: AbortSignal): Promise<HealthCheckResult> {
    try {
      const response = await fetchFn(`${baseUrl}/api/health`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal,
      });

      if (!response.ok) {
        return {
          ok: false,
          status: 'disconnected',
          message: `API responded with status ${response.status}`,
        };
      }

      const json: unknown = await response.json();
      const parsed = healthResponseSchema.safeParse(json);

      if (!parsed.success) {
        return {
          ok: false,
          status: 'disconnected',
          message: 'API returned an unexpected health response format',
        };
      }

      return {
        ok: true,
        status: 'connected',
        message: parsed.data.message,
        service: parsed.data.data.service,
      };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw error;
      }

      return {
        ok: false,
        status: 'disconnected',
        message: error instanceof Error ? error.message : 'Unable to reach BriefReady API',
      };
    }
  }

  async function understandProject(
    request: ProjectUnderstandingRequest,
    externalSignal?: AbortSignal,
  ): Promise<ProjectUnderstandingData> {
    const timeoutController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, requestTimeoutMs);

    const onExternalAbort = () => timeoutController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timeoutId);
        timeoutController.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/project-understanding`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(request),
        signal: timeoutController.signal,
      });
    } catch (error) {
      if (timedOut) {
        throw new ApiClientError(
          'The analysis request exceeded its time limit.',
          'LLM_TIMEOUT',
          504,
        );
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiClientError(
        'Unable to reach the BriefReady API. Check that the backend server is running.',
        'NETWORK_ERROR',
        0,
      );
    } finally {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new ApiClientError(
        `API returned a non-JSON response (status ${response.status}).`,
        'INVALID_RESPONSE',
        response.status,
      );
    }

    if (!response.ok) {
      const errorParsed = apiErrorResponseSchema.safeParse(json);
      if (errorParsed.success) {
        const { code, statusCode, message } = errorParsed.data.error;
        throw new ApiClientError(
          getFriendlyErrorMessage(code, statusCode, message),
          code,
          statusCode,
        );
      }
      throw new ApiClientError(
        getFriendlyErrorMessage(
          'API_ERROR',
          response.status,
          `Request failed with status ${response.status}.`,
        ),
        'API_ERROR',
        response.status,
      );
    }

    const parsed = projectUnderstandingResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiClientError(
        'The AI returned an invalid structured response. Please try again.',
        'INVALID_SCHEMA',
        502,
      );
    }

    return parsed.data.data;
  }

  async function discoverRequirements(
    request: RequirementDiscoveryRequest,
    externalSignal?: AbortSignal,
  ): Promise<RequirementDiscoveryData> {
    const timeoutController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, deepRequestTimeoutMs);

    const onExternalAbort = () => timeoutController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timeoutId);
        timeoutController.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/requirement-discovery`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(request),
        signal: timeoutController.signal,
      });
    } catch (error) {
      if (timedOut) {
        throw new ApiClientError(
          'The analysis request exceeded its time limit.',
          'LLM_TIMEOUT',
          504,
        );
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiClientError(
        'Unable to reach the BriefReady API. Check that the backend server is running.',
        'NETWORK_ERROR',
        0,
      );
    } finally {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new ApiClientError(
        `API returned a non-JSON response (status ${response.status}).`,
        'INVALID_RESPONSE',
        response.status,
      );
    }

    if (!response.ok) {
      const errorParsed = apiErrorResponseSchema.safeParse(json);
      if (errorParsed.success) {
        const { code, statusCode, message } = errorParsed.data.error;
        throw new ApiClientError(
          getFriendlyErrorMessage(code, statusCode, message),
          code,
          statusCode,
        );
      }
      throw new ApiClientError(
        getFriendlyErrorMessage(
          'API_ERROR',
          response.status,
          `Request failed with status ${response.status}.`,
        ),
        'API_ERROR',
        response.status,
      );
    }

    const parsed = requirementDiscoveryResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiClientError(
        'The AI response did not match the expected data structure.',
        'INVALID_SCHEMA',
        502,
      );
    }

    return parsed.data.data;
  }

  async function verifyEvidence(
    request: VerifyEvidenceRequest,
    externalSignal?: AbortSignal,
  ): Promise<VerificationAuditReport> {
    const timeoutController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, requestTimeoutMs);

    const onExternalAbort = () => timeoutController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timeoutId);
        timeoutController.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/analyses/verify-evidence`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(request),
        signal: timeoutController.signal,
      });
    } catch (error) {
      if (timedOut) {
        throw new ApiClientError(
          'Evidence verification timed out. Please try again.',
          'VERIFICATION_TIMEOUT',
          504,
        );
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiClientError(
        'Unable to reach the BriefReady API. Check that the backend server is running.',
        'NETWORK_ERROR',
        0,
      );
    } finally {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new ApiClientError(
        `API returned a non-JSON response (status ${response.status}).`,
        'INVALID_RESPONSE',
        response.status,
      );
    }

    if (!response.ok) {
      const errorParsed = apiErrorResponseSchema.safeParse(json);
      if (errorParsed.success) {
        const { code, statusCode, message } = errorParsed.data.error;
        throw new ApiClientError(message, code, statusCode);
      }
      throw new ApiClientError(
        `Request failed with status ${response.status}.`,
        'API_ERROR',
        response.status,
      );
    }

    const parsed = verifyEvidenceResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiClientError(
        'The verification report did not match the expected schema.',
        'INVALID_SCHEMA',
        502,
      );
    }

    return parsed.data.data;
  }

  async function refineRequirements(
    request: RefineRequirementsRequest,
    externalSignal?: AbortSignal,
  ): Promise<RequirementRefinementReport> {
    const timeoutController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, deepRequestTimeoutMs);

    const onExternalAbort = () => timeoutController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timeoutId);
        timeoutController.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/analyses/refine-requirements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(request),
        signal: timeoutController.signal,
      });
    } catch (error) {
      if (timedOut) {
        throw new ApiClientError(
          'The refinement request exceeded its time limit.',
          'LLM_TIMEOUT',
          504,
        );
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiClientError(
        'Unable to reach the BriefReady API. Check that the backend server is running.',
        'NETWORK_ERROR',
        0,
      );
    } finally {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new ApiClientError(
        `API returned a non-JSON response (status ${response.status}).`,
        'INVALID_RESPONSE',
        response.status,
      );
    }

    if (!response.ok) {
      const errorParsed = apiErrorResponseSchema.safeParse(json);
      if (errorParsed.success) {
        const { code, statusCode, message } = errorParsed.data.error;
        throw new ApiClientError(
          getFriendlyErrorMessage(code, statusCode, message),
          code,
          statusCode,
        );
      }
      throw new ApiClientError(
        getFriendlyErrorMessage(
          'API_ERROR',
          response.status,
          `Request failed with status ${response.status}.`,
        ),
        'API_ERROR',
        response.status,
      );
    }

    const parsed = refineRequirementsResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiClientError(
        'The refinement report did not match the expected schema.',
        'INVALID_SCHEMA',
        502,
      );
    }

    return parsed.data.data;
  }

  async function prioritiseRequirements(
    request: PrioritiseRequirementsRequest,
    externalSignal?: AbortSignal,
  ): Promise<RequirementPrioritisationReport> {
    const timeoutController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, deepRequestTimeoutMs);

    const onExternalAbort = () => timeoutController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timeoutId);
        timeoutController.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/analyses/prioritise-requirements`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(request),
        signal: timeoutController.signal,
      });
    } catch (error) {
      if (timedOut) {
        throw new ApiClientError(
          'The prioritisation request exceeded its time limit.',
          'LLM_TIMEOUT',
          504,
        );
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiClientError(
        'Unable to reach the BriefReady API. Check that the backend server is running.',
        'NETWORK_ERROR',
        0,
      );
    } finally {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new ApiClientError(
        `API returned a non-JSON response (status ${response.status}).`,
        'INVALID_RESPONSE',
        response.status,
      );
    }

    if (!response.ok) {
      const errorParsed = apiErrorResponseSchema.safeParse(json);
      if (errorParsed.success) {
        const { code, statusCode, message } = errorParsed.data.error;
        throw new ApiClientError(
          getFriendlyErrorMessage(code, statusCode, message),
          code,
          statusCode,
        );
      }
      throw new ApiClientError(
        getFriendlyErrorMessage(
          'API_ERROR',
          response.status,
          `Request failed with status ${response.status}.`,
        ),
        'API_ERROR',
        response.status,
      );
    }

    const parsed = prioritiseRequirementsResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiClientError(
        'The prioritisation report did not match the expected schema.',
        'INVALID_SCHEMA',
        502,
      );
    }

    return parsed.data.data;
  }

  async function generateProjectBrief(
    request: GenerateProjectBriefRequest,
    externalSignal?: AbortSignal,
  ): Promise<StructuredProjectBrief> {
    const timeoutController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, deepRequestTimeoutMs);

    const onExternalAbort = () => timeoutController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timeoutId);
        timeoutController.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/analyses/generate-project-brief`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(request),
        signal: timeoutController.signal,
      });
    } catch (error) {
      if (timedOut) {
        throw new ApiClientError(
          'Project brief generation exceeded its time limit.',
          'LLM_TIMEOUT',
          504,
        );
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiClientError(
        'Unable to reach the BriefReady API. Check that the backend server is running.',
        'NETWORK_ERROR',
        0,
      );
    } finally {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new ApiClientError(
        `API returned a non-JSON response (status ${response.status}).`,
        'INVALID_RESPONSE',
        response.status,
      );
    }

    if (!response.ok) {
      const errorParsed = apiErrorResponseSchema.safeParse(json);
      if (errorParsed.success) {
        const { code, statusCode, message } = errorParsed.data.error;
        throw new ApiClientError(
          getFriendlyErrorMessage(code, statusCode, message),
          code,
          statusCode,
        );
      }
      throw new ApiClientError(
        getFriendlyErrorMessage(
          'API_ERROR',
          response.status,
          `Request failed with status ${response.status}.`,
        ),
        'API_ERROR',
        response.status,
      );
    }

    const parsed = generateProjectBriefResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiClientError(
        'The generated project brief did not match the expected schema.',
        'INVALID_SCHEMA',
        502,
      );
    }

    return parsed.data.data;
  }

  async function generateProjectDelivery(
    request: GenerateProjectDeliveryRequest,
    externalSignal?: AbortSignal,
  ): Promise<ProjectDeliveryReport> {
    const timeoutController = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, deepRequestTimeoutMs);

    const onExternalAbort = () => timeoutController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timeoutId);
        timeoutController.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/analyses/generate-project-delivery`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(request),
        signal: timeoutController.signal,
      });
    } catch (error) {
      if (timedOut) {
        throw new ApiClientError(
          'Project delivery generation exceeded its time limit.',
          'LLM_TIMEOUT',
          504,
        );
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiClientError(
        'Unable to reach the BriefReady API. Check that the backend server is running.',
        'NETWORK_ERROR',
        0,
      );
    } finally {
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new ApiClientError(
        `API returned a non-JSON response (status ${response.status}).`,
        'INVALID_RESPONSE',
        response.status,
      );
    }

    if (!response.ok) {
      const errorParsed = apiErrorResponseSchema.safeParse(json);
      if (errorParsed.success) {
        const { code, statusCode, message } = errorParsed.data.error;
        throw new ApiClientError(
          getFriendlyErrorMessage(code, statusCode, message),
          code,
          statusCode,
        );
      }
      throw new ApiClientError(
        getFriendlyErrorMessage(
          'API_ERROR',
          response.status,
          `Request failed with status ${response.status}.`,
        ),
        'API_ERROR',
        response.status,
      );
    }

    const parsed = generateProjectDeliveryResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiClientError(
        'The generated delivery report did not match the expected schema.',
        'INVALID_SCHEMA',
        502,
      );
    }

    return parsed.data.data;
  }

  async function startPipelineJob(
    request: StartPipelineJobRequest,
    signal?: AbortSignal,
  ): Promise<PipelineJob> {
    const response = await fetchFn(`${baseUrl}/api/v1/pipeline/jobs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(request),
      signal,
    });
    const json: unknown = await response.json();
    if (!response.ok) {
      const errorParsed = apiErrorResponseSchema.safeParse(json);
      if (errorParsed.success) {
        const { code, statusCode, message } = errorParsed.data.error;
        throw new ApiClientError(
          getFriendlyErrorMessage(code, statusCode, message),
          code,
          statusCode,
        );
      }
      throw new ApiClientError(`Request failed with status ${response.status}.`, 'API_ERROR', response.status);
    }
    const parsed = startPipelineJobResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiClientError('Invalid pipeline job response.', 'INVALID_SCHEMA', 502);
    }
    return parsed.data.data;
  }

  async function getPipelineJob(jobId: string, signal?: AbortSignal): Promise<PipelineJob> {
    const response = await fetchFn(`${baseUrl}/api/v1/pipeline/jobs/${encodeURIComponent(jobId)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    const json: unknown = await response.json();
    if (!response.ok) {
      const errorParsed = apiErrorResponseSchema.safeParse(json);
      if (errorParsed.success) {
        const { code, statusCode, message } = errorParsed.data.error;
        throw new ApiClientError(
          getFriendlyErrorMessage(code, statusCode, message),
          code,
          statusCode,
        );
      }
      throw new ApiClientError(`Request failed with status ${response.status}.`, 'API_ERROR', response.status);
    }
    const parsed = getPipelineJobResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiClientError('Invalid pipeline status response.', 'INVALID_SCHEMA', 502);
    }
    return parsed.data.data;
  }

  async function resumePipelineJob(
    jobId: string,
    request: ResumePipelineJobRequest,
    signal?: AbortSignal,
  ): Promise<PipelineJob> {
    const response = await fetchFn(
      `${baseUrl}/api/v1/pipeline/jobs/${encodeURIComponent(jobId)}/resume`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(request),
        signal,
      },
    );
    const json: unknown = await response.json();
    if (!response.ok) {
      const errorParsed = apiErrorResponseSchema.safeParse(json);
      if (errorParsed.success) {
        const { code, statusCode, message } = errorParsed.data.error;
        throw new ApiClientError(
          getFriendlyErrorMessage(code, statusCode, message),
          code,
          statusCode,
        );
      }
      throw new ApiClientError(`Request failed with status ${response.status}.`, 'API_ERROR', response.status);
    }
    const parsed = resumePipelineJobResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new ApiClientError('Invalid pipeline resume response.', 'INVALID_SCHEMA', 502);
    }
    return parsed.data.data;
  }

  return {
    baseUrl,
    checkHealth,
    understandProject,
    discoverRequirements,
    verifyEvidence,
    refineRequirements,
    prioritiseRequirements,
    generateProjectBrief,
    generateProjectDelivery,
    startPipelineJob,
    getPipelineJob,
    resumePipelineJob,
  };
}

export const apiClient = createApiClient();
