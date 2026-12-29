import {
  getPipelineJobResponseSchema,
  resumePipelineJobResponseSchema,
  startPipelineJobResponseSchema,
} from '@briefready/schemas';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/index.js';
import { type LLMProvider, LLMProviderError } from '../src/providers/llm/llm-provider.interface.js';
import {
  D1PipelineJobStore,
  InMemoryPipelineJobStore,
} from '../src/services/pipeline/pipeline-job-store.js';
import {
  PIPELINE_STEP_ABANDONED_CODE,
  PipelineConflictError,
  PipelineOrchestratorService,
} from '../src/services/pipeline/pipeline-orchestrator.service.js';

const REQUEST =
  'Build an online store where customers can browse products, add items to cart, and place orders.';

const P3_PAYLOAD = {
  projectTitle: 'Online Store',
  projectType: 'E-commerce website',
  domain: 'Retail',
  subdomain: null,
  primaryObjective: {
    description: 'Sell products online.',
    problemAddressed: null,
    intendedOutcome: 'Customers purchase online.',
    basis: 'explicit',
    evidence: 'online store',
  },
  targetUsers: [{ name: 'Customers', basis: 'explicit', evidence: 'customers' }],
  secondaryUsers: [],
  stakeholders: [],
  primaryWorkflows: [],
  coreConcepts: [],
  projectCharacteristics: [],
  contextualConsiderations: [],
  unknowns: [{ topic: 'Payment gateway', description: 'Not decided.' }],
};

const P4_PAYLOAD = {
  discoveredRequirements: [
    {
      id: 'REQ-001',
      title: 'Product browsing',
      description: 'Customers browse products.',
      category: 'Catalog',
      requirementType: 'functional',
      status: 'confirmed',
      basis: 'explicit',
      evidence: { quote: 'browse products', source: 'original_request' },
      reasoning: 'Requested.',
      importance: 'critical',
      decisionNeeded: false,
      dependencies: [],
      suggestedApproach: null,
    },
  ],
  importantDecisions: ['Choose payment gateway.'],
  dependencyInsights: [],
};

const P6_PAYLOAD = {
  refinedRequirements: [
    {
      id: 'REF-REQ-001',
      originalRequirementId: 'REQ-001',
      refinedTitle: 'Product Browsing',
      refinedDescription: 'Customers can browse available products.',
      requirementCategory: 'Catalog',
      requirementType: 'functional',
      additionalDimensions: [],
      refinementStatus: 'refined',
      qualityAssessment: {
        clarity: { score: 4, explanation: 'Clear.' },
        completeness: { score: 4, explanation: 'Good.' },
        consistency: { score: 4, explanation: 'Consistent.' },
        testability: { score: 4, explanation: 'Testable.' },
        feasibility: { score: 4, explanation: 'Feasible.' },
        traceability: { score: 5, explanation: 'Verified.' },
        atomicity: { score: 4, explanation: 'Atomic.' },
        unambiguity: { score: 4, explanation: 'Clear.' },
      },
      qualityIssues: [],
      atomicityStatus: 'atomic',
      parentRequirementId: null,
      clarificationNeeded: false,
      clarificationQuestion: null,
      clarificationWhyItMatters: null,
      implementationImpact: null,
      proposedAcceptanceCriteria: [],
      refinementRationale: 'Minor cleanup.',
    },
  ],
  duplicateCandidates: [],
  conflicts: [],
};

const P7_PAYLOAD = {
  assessments: [
    {
      requirementId: 'REQ-001',
      businessValue: { score: 5, explanation: 'Core.' },
      userImpact: { score: 5, explanation: 'All users.' },
      risk: { score: 2, explanation: 'Low.' },
      urgency: { score: 5, explanation: 'First.' },
      effort: 'medium',
      effortExplanation: 'Catalog.',
      priorityRationale: 'Foundation.',
      moscow: 'must_have',
      moscowRationale: 'Essential.',
      recommendedStage: 'Foundation',
      stageRationale: 'First.',
    },
  ],
  dependencies: [],
};

const P8_PAYLOAD = {
  executiveSummaryNarrative: 'Online store enabling product browsing and orders.',
  overviewDescription: 'Web storefront for retail customers.',
  keyCapabilities: ['Product browsing'],
  businessObjectives: [],
  workflowNarratives: [],
  technicalRecommendations: [],
  recommendations: [],
};

const P9_PAYLOAD = {
  deliverables: [
    {
      tempKey: 'D1',
      parentTempKey: null,
      title: 'Storefront Web App',
      description: 'Customer storefront.',
      category: 'Web Application',
      classification: 'established',
      relatedRequirementIds: ['REQ-001'],
      relatedAcceptanceCriteriaIds: [],
      assumptions: [],
      exclusions: [],
      completionConditions: [{ statement: 'Products are displayed.', status: 'established' }],
      rationale: 'Confirmed REQ-001.',
    },
  ],
  questions: [
    {
      questionTitle: 'Payment gateway choice',
      questionText: 'Which payment gateway should be integrated?',
      category: 'Data and Integrations',
      relatedRequirementIds: ['REQ-001'],
      relatedDeliverableTempKeys: ['D1'],
      originatingIssueIds: [],
      priority: 'high',
      urgency: 'high',
      impactIfUnanswered: 'Blocks payments.',
      suggestedAnswerOptions: [],
      rationale: 'Not specified.',
    },
  ],
  definitionOfDone: [
    {
      title: 'Product browsing tested',
      description: 'Verify browsing.',
      level: 'requirement',
      relatedRequirementIds: ['REQ-001'],
      relatedDeliverableTempKeys: ['D1'],
      relatedAcceptanceCriteriaIds: [],
      category: 'Quality',
      verificationMethod: 'Functional Testing',
      evidenceRequired: 'Test report.',
      priority: 'critical',
      requiresClientApproval: false,
      rationale: 'REQ-001 check.',
    },
  ],
};

function makePhaseProvider(handler: (callIndex: number) => Promise<unknown> | unknown): {
  provider: LLMProvider;
  getCalls: () => number;
} {
  let calls = 0;
  const provider: LLMProvider = {
    name: 'mock-gemini',
    model: 'gemini-helium',
    generateStructuredJson: vi.fn().mockImplementation(async () => {
      const idx = calls++;
      const payload = await handler(idx);
      return {
        rawText: JSON.stringify(payload),
        provider: 'mock-gemini',
        model: 'gemini-helium',
      };
    }),
  };
  return { provider, getCalls: () => calls };
}

const ALL_PAYLOADS = [P3_PAYLOAD, P4_PAYLOAD, P6_PAYLOAD, P7_PAYLOAD, P8_PAYLOAD, P9_PAYLOAD];

describe('Phase 10+ — Asynchronous Pipeline Orchestrator (Scenarios 1–10)', () => {
  it('1. runs complete successful pipeline (Phases 3 → 9) preserving progressive outputs', async () => {
    const store = new InMemoryPipelineJobStore();
    const { provider } = makePhaseProvider((idx) => ALL_PAYLOADS[idx]);
    const orchestrator = new PipelineOrchestratorService({
      store,
      fastProvider: provider,
      deepProvider: provider,
      baseRetryDelayMs: 0,
      sleepFn: async () => undefined,
    });

    const job = await orchestrator.createJob(REQUEST, 'deep');
    const final = await orchestrator.executeFrom(job.jobId, 0);

    expect(final.status).toBe('completed');
    expect(final.failedPhase).toBeNull();
    expect(final.results.understanding).not.toBeNull();
    expect(final.results.discovery).not.toBeNull();
    expect(final.results.verification).not.toBeNull();
    expect(final.results.refinement).not.toBeNull();
    expect(final.results.prioritisation).not.toBeNull();
    expect(final.results.brief).not.toBeNull();
    expect(final.results.delivery).not.toBeNull();
    expect(final.phases).toHaveLength(7);
  });

  it('2. retries transient Gemini 503 and completes phase automatically', async () => {
    const store = new InMemoryPipelineJobStore();
    const { provider } = makePhaseProvider((idx) => {
      if (idx === 1) {
        throw new LLMProviderError({
          code: 'LLM_UNAVAILABLE',
          message: 'Service overloaded',
          statusCode: 503,
          retryable: true,
        });
      }
      const mappedIdx = idx > 1 ? idx - 1 : idx;
      return ALL_PAYLOADS[mappedIdx];
    });
    const orchestrator = new PipelineOrchestratorService({
      store,
      fastProvider: provider,
      deepProvider: provider,
      maxAttemptsPerPhase: 3,
      baseRetryDelayMs: 0,
      sleepFn: async () => undefined,
    });

    const job = await orchestrator.createJob(REQUEST, 'essential');
    const final = await orchestrator.executeFrom(job.jobId, 0);

    expect(final.status).toBe('completed');
    expect(final.phases[1]?.attempts).toBe(2);
  });

  it('3 & 4. retries 429 up to maxAttempts, fails fast without auto-retrying LLM_TIMEOUT, and preserves earlier phases', async () => {
    // 429 retries up to maxAttempts
    const rateStore = new InMemoryPipelineJobStore();
    const { provider: rateProvider } = makePhaseProvider((idx) => {
      if (idx === 0) return P3_PAYLOAD;
      throw new LLMProviderError({
        code: 'LLM_RATE_LIMITED',
        message: 'Rate limited',
        statusCode: 429,
        retryable: true,
      });
    });
    const rateOrch = new PipelineOrchestratorService({
      store: rateStore,
      fastProvider: rateProvider,
      deepProvider: rateProvider,
      maxAttemptsPerPhase: 2,
      baseRetryDelayMs: 0,
      sleepFn: async () => undefined,
    });
    const rateJob = await rateOrch.createJob(REQUEST, 'deep');
    const rateFinal = await rateOrch.executeFrom(rateJob.jobId, 0);
    expect(rateFinal.status).toBe('partial');
    expect(rateFinal.failedPhase).toBe('phase4_discovery');
    expect(rateFinal.phases[1]?.attempts).toBe(2);
    expect(rateFinal.results.understanding).not.toBeNull();
    expect(rateFinal.results.discovery).toBeNull();

    // LLM_TIMEOUT must NOT auto-retry (avoids 6-minute retry loop & wasted quota!)
    const timeoutStore = new InMemoryPipelineJobStore();
    const { provider: timeoutProvider } = makePhaseProvider((idx) => {
      if (idx === 0) return P3_PAYLOAD;
      throw new LLMProviderError({
        code: 'LLM_TIMEOUT',
        message: 'Timed out',
        statusCode: 504,
        retryable: true,
      });
    });
    const timeoutOrch = new PipelineOrchestratorService({
      store: timeoutStore,
      fastProvider: timeoutProvider,
      deepProvider: timeoutProvider,
      maxAttemptsPerPhase: 2,
      baseRetryDelayMs: 0,
      sleepFn: async () => undefined,
    });
    const timeoutJob = await timeoutOrch.createJob(REQUEST, 'essential');
    const timeoutFinal = await timeoutOrch.executeFrom(timeoutJob.jobId, 0);
    expect(timeoutFinal.status).toBe('partial');
    expect(timeoutFinal.failedPhase).toBe('phase4_discovery');
    expect(timeoutFinal.phases[1]?.attempts).toBe(1);
    expect(timeoutFinal.phases[1]?.errorMessage).toContain('120s limit');
    expect(timeoutFinal.results.understanding).not.toBeNull();
  });

  it('5, 7 & 8. preserves Phases 3–5 on Phase 6 failure and resumes strictly from Phase 6 without regenerating Phases 3–5', async () => {
    const store = new InMemoryPipelineJobStore();
    let failRefinement = true;
    let p3Calls = 0;
    const { provider } = makePhaseProvider((idx) => {
      if (idx === 0) {
        p3Calls += 1;
        return P3_PAYLOAD;
      }
      if (idx === 1) return P4_PAYLOAD;
      if (failRefinement) {
        throw new LLMProviderError({
          code: 'LLM_INVALID_JSON',
          message: 'Bad JSON',
          statusCode: 502,
          retryable: false, // permanent error — must NOT retry!
        });
      }
      return ALL_PAYLOADS[idx - 0];
    });
    const orchestrator = new PipelineOrchestratorService({
      store,
      fastProvider: provider,
      deepProvider: provider,
      maxAttemptsPerPhase: 3,
      baseRetryDelayMs: 0,
      sleepFn: async () => undefined,
    });

    const job = await orchestrator.createJob(REQUEST, 'deep');
    const partial = await orchestrator.executeFrom(job.jobId, 0);

    expect(partial.status).toBe('partial');
    expect(partial.failedPhase).toBe('phase6_refinement');
    expect(partial.phases[3]?.attempts).toBe(1); // non-retryable stopped on attempt 1
    expect(partial.results.understanding).not.toBeNull();
    expect(partial.results.discovery).not.toBeNull();
    expect(partial.results.verification).not.toBeNull();
    expect(partial.results.refinement).toBeNull();

    // Resume from Phase 6 — Phases 3–5 must NOT rerun!
    failRefinement = false;
    const { startIndex } = await orchestrator.prepareResume(
      job.jobId,
      partial.sourceFingerprint,
      'phase6_refinement',
    );
    expect(startIndex).toBe(3);

    // Override remaining calls for P6, P7, P8, P9
    const { provider: resumeProvider } = makePhaseProvider((idx) => ALL_PAYLOADS[idx + 2]);
    const resumeOrchestrator = new PipelineOrchestratorService({
      store,
      fastProvider: resumeProvider,
      deepProvider: resumeProvider,
      baseRetryDelayMs: 0,
      sleepFn: async () => undefined,
    });
    const resumedFinal = await resumeOrchestrator.executeFrom(job.jobId, startIndex);

    expect(resumedFinal.status).toBe('completed');
    expect(p3Calls).toBe(1); // Phase 3 was NOT re-executed!
    expect(resumedFinal.results.refinement).not.toBeNull();
    expect(resumedFinal.results.delivery).not.toBeNull();
  });

  it('6. preserves Phases 3–6 on Phase 7 failure', async () => {
    const store = new InMemoryPipelineJobStore();
    const { provider } = makePhaseProvider((idx) => {
      if (idx === 0) return P3_PAYLOAD;
      if (idx === 1) return P4_PAYLOAD;
      if (idx === 2) return P6_PAYLOAD;
      throw new LLMProviderError({
        code: 'LLM_TIMEOUT',
        message: 'Timed out',
        statusCode: 504,
        retryable: true,
      });
    });
    const orchestrator = new PipelineOrchestratorService({
      store,
      fastProvider: provider,
      deepProvider: provider,
      maxAttemptsPerPhase: 1,
      baseRetryDelayMs: 0,
      sleepFn: async () => undefined,
    });

    const job = await orchestrator.createJob(REQUEST, 'deep');
    const partial = await orchestrator.executeFrom(job.jobId, 0);

    expect(partial.status).toBe('partial');
    expect(partial.failedPhase).toBe('phase7_prioritisation');
    expect(partial.results.understanding).not.toBeNull();
    expect(partial.results.discovery).not.toBeNull();
    expect(partial.results.verification).not.toBeNull();
    expect(partial.results.refinement).not.toBeNull();
    expect(partial.results.prioritisation).toBeNull();
  });

  it('9 & 10. rejects duplicate concurrent jobs and stale resume fingerprints with 409', async () => {
    const store = new InMemoryPipelineJobStore();
    const { provider } = makePhaseProvider((idx) => ALL_PAYLOADS[idx]);
    const orchestrator = new PipelineOrchestratorService({
      store,
      fastProvider: provider,
      deepProvider: provider,
      baseRetryDelayMs: 0,
      sleepFn: async () => undefined,
    });

    const job = await orchestrator.createJob(REQUEST, 'deep');
    await expect(orchestrator.createJob(REQUEST, 'deep')).rejects.toThrow(PipelineConflictError);

    const finished = await orchestrator.executeFrom(job.jobId, 0);
    expect(finished.status).toBe('completed');

    await expect(
      orchestrator.prepareResume(job.jobId, computeSourceFingerprint('modified request text')),
    ).rejects.toThrow(PipelineConflictError);
  });

  it('11. persists jobs in D1PipelineJobStore across simulated isolates and fails fast in production when bindings are missing', async () => {
    const rows = new Map<string, { job_json: string; dedupe_key: string; status: string }>();
    const fakeDb = {
      prepare: (sql: string) => ({
        bind: (...args: unknown[]) => ({
          first: async () => {
            if (sql.includes('WHERE job_id = ?')) {
              const row = rows.get(String(args[0]));
              return row ? { job_json: row.job_json } : null;
            }
            if (sql.includes('WHERE dedupe_key = ?')) {
              for (const row of rows.values()) {
                if (
                  row.dedupe_key === String(args[0]) &&
                  (row.status === 'pending' || row.status === 'running')
                ) {
                  return { job_json: row.job_json };
                }
              }
              return null;
            }
            return null;
          },
          run: async () => {
            const [jobId, dedupeKey, , , status, , , jobJson] = args as string[];
            rows.set(jobId!, { dedupe_key: dedupeKey!, status: status!, job_json: jobJson! });
            return { success: true };
          },
        }),
      }),
    } as unknown as D1Database;

    const { provider } = makePhaseProvider((idx) => ALL_PAYLOADS[idx]);
    // Isolate A creates job in D1
    const storeA = new D1PipelineJobStore(fakeDb);
    const orchA = new PipelineOrchestratorService({
      store: storeA,
      fastProvider: provider,
      deepProvider: provider,
      baseRetryDelayMs: 0,
      sleepFn: async () => undefined,
    });
    const created = await orchA.createJob(REQUEST, 'deep');

    // Isolate B (completely separate instance) reads & deduplicates from D1!
    const storeB = new D1PipelineJobStore(fakeDb);
    const loadedFromIsolateB = await storeB.get(created.jobId);
    expect(loadedFromIsolateB?.jobId).toBe(created.jobId);
    const activeInIsolateB = await storeB.findActiveByKey(
      `${created.sourceFingerprint}:deep`,
    );
    expect(activeInIsolateB?.jobId).toBe(created.jobId);

    // Production route MUST reject missing bindings with 503 (never silently use waitUntil)
    const prodApp = createApp({ llmProvider: provider });
    const missingInfraRes = await prodApp.request(
      '/api/v1/pipeline/jobs',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ originalRequest: REQUEST, analysisMode: 'deep' }),
      },
      { ENVIRONMENT: 'production' },
    );
    expect(missingInfraRes.status).toBe(503);

    // With PIPELINE_DB + PIPELINE_WORKFLOW bound, route creates a durable Workflow instance
    const workflowCreateSpy = vi.fn().mockResolvedValue({ id: 'wf-1' });
    const wfApp = createApp({ llmProvider: provider });
    const wfRes = await wfApp.request(
      '/api/v1/pipeline/jobs',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ originalRequest: REQUEST, analysisMode: 'essential' }),
      },
      {
        ENVIRONMENT: 'production',
        PIPELINE_DB: fakeDb,
        PIPELINE_WORKFLOW: { create: workflowCreateSpy } as unknown as Workflow<never>,
      },
    );
    expect(wfRes.status).toBe(202);
    expect(workflowCreateSpy).toHaveBeenCalledTimes(1);
    const createdPayload = startPipelineJobResponseSchema.parse(await wfRes.json()).data;
    expect(workflowCreateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: createdPayload.jobId,
        params: expect.objectContaining({ jobId: createdPayload.jobId, startIndex: 0 }),
      }),
    );
  });

  it('serves POST /api/v1/pipeline/jobs (202), GET status (200), and POST resume via Hono routes', async () => {
    const store = new InMemoryPipelineJobStore();
    const { provider } = makePhaseProvider((idx) => ALL_PAYLOADS[idx]);
    const app = createApp({
      llmProvider: provider,
      pipelineStore: store,
      pipelineMaxAttempts: 1,
      pipelineBaseRetryDelayMs: 0,
      pipelineSleepFn: async () => undefined,
    });

    const startRes = await app.request('/api/v1/pipeline/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ originalRequest: REQUEST, analysisMode: 'essential' }),
    });
    expect(startRes.status).toBe(202);
    const started = startPipelineJobResponseSchema.parse(await startRes.json()).data;

    // Wait briefly for background execution in unit test
    await new Promise((r) => setTimeout(r, 30));

    const getRes = await app.request(`/api/v1/pipeline/jobs/${started.jobId}`);
    expect(getRes.status).toBe(200);
    const latest = getPipelineJobResponseSchema.parse(await getRes.json()).data;
    expect(latest.status).toBe('completed');

    const resumeRes = await app.request(`/api/v1/pipeline/jobs/${started.jobId}/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        expectedSourceFingerprint: latest.sourceFingerprint,
        fromPhase: 'phase9_delivery',
      }),
    });
    expect(resumeRes.status).toBe(202);
    resumePipelineJobResponseSchema.parse(await resumeRes.json());
  });

  it('12. detects abandoned workflows, marks PIPELINE_STEP_ABANDONED, preserves completed phases, and allows resuming from failed phase', async () => {
    const store = new InMemoryPipelineJobStore();
    const { provider } = makePhaseProvider((idx) => ALL_PAYLOADS[idx]);
    const baseOrch = new PipelineOrchestratorService({
      store,
      fastProvider: provider,
      deepProvider: provider,
      maxAttemptsPerPhase: 2,
      baseRetryDelayMs: 0,
      sleepFn: async () => undefined,
    });

    // Build a realistic job stuck at phase8_brief with Phases 3–7 already completed.
    const job = await baseOrch.createJob(REQUEST, 'essential');
    // Execute Phases 3–7 via runSinglePhase so real validated outputs exist.
    await baseOrch.runSinglePhase(job, 'phase3_understanding', 'r-p3');
    await baseOrch.runSinglePhase(job, 'phase4_discovery', 'r-p4');
    await baseOrch.runSinglePhase(job, 'phase5_verification', 'r-p5');
    await baseOrch.runSinglePhase(job, 'phase6_refinement', 'r-p6');
    await baseOrch.runSinglePhase(job, 'phase7_prioritisation', 'r-p7');

    const staleIso = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    job.status = 'running';
    job.currentPhase = 'phase8_brief';
    job.updatedAt = staleIso;
    job.phases[0]!.status = 'completed';
    job.phases[1]!.status = 'completed';
    job.phases[2]!.status = 'needs_review';
    job.phases[3]!.status = 'completed';
    job.phases[3]!.maxAttempts = 3; // historical pre-fix value
    job.phases[4]!.status = 'completed';
    job.phases[5]!.status = 'running';
    job.phases[5]!.attempts = 1;
    job.phases[5]!.maxAttempts = 3; // historical pre-fix value
    job.phases[5]!.startedAt = staleIso;
    await store.save(job);

    // 12a. Stopped workflow status ('terminated') immediately reconciles even before 15m check
    const terminatedApp = createApp({
      llmProvider: provider,
      pipelineStore: store,
      pipelineMaxAttempts: 2,
      pipelineWorkflowStatusChecker: async () => 'terminated',
    });
    const getRes = await terminatedApp.request(`/api/v1/pipeline/jobs/${job.jobId}`);
    expect(getRes.status).toBe(200);
    const reconciled = getPipelineJobResponseSchema.parse(await getRes.json()).data;
    expect(reconciled.status).toBe('partial');
    expect(reconciled.currentPhase).toBeNull();
    expect(reconciled.failedPhase).toBe('phase8_brief');
    expect(reconciled.phases[5]?.status).toBe('failed');
    expect(reconciled.phases[5]?.errorCode).toBe(PIPELINE_STEP_ABANDONED_CODE);
    expect(reconciled.results.understanding).not.toBeNull();
    expect(reconciled.results.prioritisation).not.toBeNull();
    expect(reconciled.results.brief).toBeNull();

    // 12b. Stale job (>15m) with no workflow checker also reconciles & can resume from phase8_brief
    job.status = 'running';
    job.currentPhase = 'phase8_brief';
    job.failedPhase = null;
    job.updatedAt = staleIso;
    job.phases[5]!.status = 'running';
    job.phases[5]!.errorCode = null;
    job.phases[5]!.errorMessage = null;
    await store.save(job);

    const { provider: resumeProvider } = makePhaseProvider((idx) =>
      idx === 0 ? P8_PAYLOAD : P9_PAYLOAD,
    );
    const resumeApp = createApp({
      llmProvider: resumeProvider,
      pipelineStore: store,
      pipelineMaxAttempts: 2,
      pipelineBaseRetryDelayMs: 0,
      pipelineSleepFn: async () => undefined,
      pipelineWorkflowStatusChecker: async () => null,
    });
    const resumeRes = await resumeApp.request(`/api/v1/pipeline/jobs/${job.jobId}/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        expectedSourceFingerprint: job.sourceFingerprint,
      }),
    });
    expect(resumeRes.status).toBe(202);
    const resumed = resumePipelineJobResponseSchema.parse(await resumeRes.json()).data;
    // Resuming resets maxAttempts to the current cap (2 = 1 initial + 1 retry)
    expect(resumed.phases[5]?.maxAttempts).toBe(2);
    expect(resumed.phases[6]?.maxAttempts).toBe(2);
    // Completed Phases 3–7 remain untouched!
    expect(resumed.phases[0]?.status).toBe('completed');
    expect(resumed.phases[2]?.status).toBe('needs_review');
    expect(resumed.phases[4]?.status).toBe('completed');

    await new Promise((r) => setTimeout(r, 40));
    const finalRes = await resumeApp.request(`/api/v1/pipeline/jobs/${job.jobId}`);
    const finalJob = getPipelineJobResponseSchema.parse(await finalRes.json()).data;
    expect(finalJob.status).toBe('completed');
    expect(finalJob.results.brief).not.toBeNull();
    expect(finalJob.results.delivery).not.toBeNull();
    // Only Phase 8 & Phase 9 invoked the resume provider (Phases 3–7 NOT rerun!)
    expect(resumeProvider.generateStructuredJson).toHaveBeenCalledTimes(2);
  });
});
