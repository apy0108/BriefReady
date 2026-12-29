import {
  resumePipelineJobRequestSchema,
  startPipelineJobRequestSchema,
} from '@briefready/schemas';
import type {
  APIErrorResponse,
  GetPipelineJobResponse,
  ResumePipelineJobResponse,
  StartPipelineJobResponse,
} from '@briefready/shared-types';
import { Hono } from 'hono';
import type { AppEnv } from '../config/env.js';
import { createLLMProvider } from '../providers/llm/llm-provider.factory.js';
import type { LLMProvider } from '../providers/llm/llm-provider.interface.js';
import {
  D1PipelineJobStore,
  defaultPipelineJobStore,
  type PipelineJobStore,
} from '../services/pipeline/pipeline-job-store.js';
import {
  PipelineConflictError,
  PipelineOrchestratorService,
  reconcileAbandonedPipelineJob,
  type WorkflowExecutionStatus,
} from '../services/pipeline/pipeline-orchestrator.service.js';

export interface CreatePipelineRoutesOptions {
  llmProvider?: LLMProvider;
  store?: PipelineJobStore;
  maxAttemptsPerPhase?: number;
  baseRetryDelayMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
  /** Optional hook for inspecting Workflow execution state in tests. */
  workflowStatusChecker?: (
    env: AppEnv['Bindings'] | undefined,
    workflowInstanceId: string,
  ) => Promise<WorkflowExecutionStatus | null>;
}

async function defaultCheckWorkflowStatus(
  env: AppEnv['Bindings'] | undefined,
  workflowInstanceId: string,
): Promise<WorkflowExecutionStatus | null> {
  if (!env?.PIPELINE_WORKFLOW || typeof env.PIPELINE_WORKFLOW.get !== 'function') {
    return null;
  }
  try {
    const instance = await env.PIPELINE_WORKFLOW.get(workflowInstanceId);
    const statusResult = await instance.status();
    return statusResult.status;
  } catch (err) {
    const message = err instanceof Error ? err.message.toLowerCase() : '';
    if (message.includes('not found') || message.includes('does not exist')) {
      return 'missing';
    }
    return null;
  }
}

function scheduleLocalFallbackWork(
  c: { executionCtx?: { waitUntil: (promise: Promise<unknown>) => void } },
  promise: Promise<unknown>,
): void {
  const safePromise = promise.catch((err) => {
    console.warn(
      JSON.stringify({
        stage: 'pipeline_local_background_error',
        error: err instanceof Error ? err.message : 'Unknown background error',
      }),
    );
  });

  try {
    if (c.executionCtx && typeof c.executionCtx.waitUntil === 'function') {
      c.executionCtx.waitUntil(safePromise);
      return;
    }
  } catch {
    // Accessing executionCtx outside Cloudflare Workers runtime throws in unit tests.
  }
  void safePromise;
}

export function createPipelineRoutes(options: CreatePipelineRoutesOptions = {}): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  const resolveStore = (env?: AppEnv['Bindings']): PipelineJobStore => {
    if (options.store) return options.store;
    if (env?.PIPELINE_DB) return new D1PipelineJobStore(env.PIPELINE_DB);
    return defaultPipelineJobStore;
  };

  const makeOrchestrator = (env: AppEnv['Bindings'] | undefined, store: PipelineJobStore) => {
    const fastProvider = options.llmProvider ?? createLLMProvider(env, 'fast');
    const deepProvider = options.llmProvider ?? createLLMProvider(env, 'deep');
    return new PipelineOrchestratorService({
      store,
      fastProvider,
      deepProvider,
      maxAttemptsPerPhase: options.maxAttemptsPerPhase,
      baseRetryDelayMs: options.baseRetryDelayMs,
      sleepFn: options.sleepFn,
    });
  };

  const checkWorkflowStatus = options.workflowStatusChecker ?? defaultCheckWorkflowStatus;

  const checkProductionInfra = (env?: AppEnv['Bindings']): APIErrorResponse['error'] | null => {
    if (env?.ENVIRONMENT !== 'production') return null;
    if (!env.PIPELINE_DB || !env.PIPELINE_WORKFLOW) {
      return {
        code: 'PIPELINE_INFRA_NOT_CONFIGURED',
        message:
          'Durable pipeline infrastructure (PIPELINE_DB and PIPELINE_WORKFLOW) is not configured for production.',
        statusCode: 503,
        requestId: 'infra-check',
      };
    }
    return null;
  };

  router.post('/v1/pipeline/jobs', async (c) => {
    const infraErr = checkProductionInfra(c.env);
    if (infraErr) {
      return c.json(
        {
          success: false,
          error: { ...infraErr, requestId: c.get('requestId') },
        } satisfies APIErrorResponse,
        503,
      );
    }

    const contentType = c.req.header('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Content-Type must be application/json.',
          statusCode: 415,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 415);
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
          statusCode: 400,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 400);
    }

    const parsed = startPipelineJobRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: firstIssue
            ? `${firstIssue.path.join('.') || 'request'}: ${firstIssue.message}`
            : 'Invalid pipeline job request.',
          statusCode: 400,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 400);
    }

    const store = resolveStore(c.env);
    const orchestrator = makeOrchestrator(c.env, store);
    let job;
    try {
      job = await orchestrator.createJob(parsed.data.originalRequest, parsed.data.analysisMode);
    } catch (err) {
      if (err instanceof PipelineConflictError) {
        const payload: APIErrorResponse = {
          success: false,
          error: {
            code: err.code,
            message: err.message,
            statusCode: 409,
            requestId: c.get('requestId'),
          },
        };
        return c.json(payload, 409);
      }
      throw err;
    }

    // Production durable execution: Cloudflare Workflows (no 30s waitUntil limit).
    if (c.env?.PIPELINE_WORKFLOW) {
      job.workflowInstanceId = job.jobId;
      await store.save(job);
      await c.env.PIPELINE_WORKFLOW.create({
        id: job.jobId,
        params: {
          jobId: job.jobId,
          startIndex: 0,
          requestId: c.get('requestId'),
        },
      });
    } else {
      // Local dev / unit-test execution path (explicitly rejected in production above).
      scheduleLocalFallbackWork(c, orchestrator.executeFrom(job.jobId, 0, c.get('requestId')));
    }

    const response: StartPipelineJobResponse = {
      success: true,
      message: 'Analysis pipeline job started',
      data: job,
    };
    return c.json(response, 202);
  });

  router.get('/v1/pipeline/jobs/:jobId', async (c) => {
    const store = resolveStore(c.env);
    let job = await store.get(c.req.param('jobId'));
    if (!job) {
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'JOB_NOT_FOUND',
          message: 'Analysis pipeline job not found.',
          statusCode: 404,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 404);
    }

    if (job.status === 'pending' || job.status === 'running') {
      const workflowId = job.workflowInstanceId ?? job.jobId;
      const workflowStatus = await checkWorkflowStatus(c.env, workflowId);
      const reconciled = await reconcileAbandonedPipelineJob(job, store, { workflowStatus });
      job = reconciled.job;
    }

    const response: GetPipelineJobResponse = {
      success: true,
      message: 'Analysis pipeline job status retrieved',
      data: job,
    };
    return c.json(response, 200);
  });

  router.post('/v1/pipeline/jobs/:jobId/resume', async (c) => {
    const infraErr = checkProductionInfra(c.env);
    if (infraErr) {
      return c.json(
        {
          success: false,
          error: { ...infraErr, requestId: c.get('requestId') },
        } satisfies APIErrorResponse,
        503,
      );
    }

    const contentType = c.req.header('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Content-Type must be application/json.',
          statusCode: 415,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 415);
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
          statusCode: 400,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 400);
    }

    const parsed = resumePipelineJobRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const payload: APIErrorResponse = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid resume request.',
          statusCode: 400,
          requestId: c.get('requestId'),
        },
      };
      return c.json(payload, 400);
    }

    const store = resolveStore(c.env);
    const existing = await store.get(c.req.param('jobId'));
    const workflowStatus =
      existing && (existing.status === 'pending' || existing.status === 'running')
        ? await checkWorkflowStatus(c.env, existing.workflowInstanceId ?? existing.jobId)
        : null;

    const orchestrator = makeOrchestrator(c.env, store);
    let resumed;
    try {
      resumed = await orchestrator.prepareResume(
        c.req.param('jobId'),
        parsed.data.expectedSourceFingerprint,
        parsed.data.fromPhase,
        { workflowStatus },
      );
    } catch (err) {
      if (err instanceof PipelineConflictError) {
        const payload: APIErrorResponse = {
          success: false,
          error: {
            code: err.code,
            message: err.message,
            statusCode: 409,
            requestId: c.get('requestId'),
          },
        };
        return c.json(payload, 409);
      }
      if (err instanceof Error && err.message === 'JOB_NOT_FOUND') {
        const payload: APIErrorResponse = {
          success: false,
          error: {
            code: 'JOB_NOT_FOUND',
            message: 'Analysis pipeline job not found.',
            statusCode: 404,
            requestId: c.get('requestId'),
          },
        };
        return c.json(payload, 404);
      }
      throw err;
    }

    if (c.env?.PIPELINE_WORKFLOW) {
      const workflowInstanceId = `${resumed.job.jobId}-r${resumed.startIndex}-${Date.now()}`;
      resumed.job.workflowInstanceId = workflowInstanceId;
      await store.save(resumed.job);
      await c.env.PIPELINE_WORKFLOW.create({
        id: workflowInstanceId,
        params: {
          jobId: resumed.job.jobId,
          startIndex: resumed.startIndex,
          requestId: c.get('requestId'),
        },
      });
    } else {
      scheduleLocalFallbackWork(
        c,
        orchestrator.executeFrom(resumed.job.jobId, resumed.startIndex, c.get('requestId')),
      );
    }

    const response: ResumePipelineJobResponse = {
      success: true,
      message: 'Analysis pipeline job resumed',
      data: resumed.job,
    };
    return c.json(response, 202);
  });

  return router;
}
