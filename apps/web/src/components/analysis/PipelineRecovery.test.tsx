// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type {
  PipelineJob,
  ProjectDeliveryReport,
  StructuredProjectBrief,
} from '@briefready/shared-types';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { PipelineProgressPanel } from '@/components/analysis/PipelineProgressPanel';
import { ProjectDeliveryPanel } from '@/components/analysis/ProjectDeliveryPanel';
import { ProjectBriefPanel } from '@/components/brief/ProjectBriefPanel';
import type { PipelineClientService } from '@/services/pipeline-service';

function makeBakeryJob(overrides: Partial<PipelineJob> = {}): PipelineJob {
  const now = new Date().toISOString();
  return {
    jobId: 'job-test-bakery-1',
    sourceFingerprint: 'fp-bakery-1',
    originalRequest:
      'I own a small bakery in Pune and want a website to showcase cakes and accept orders.',
    analysisMode: 'essential',
    status: 'partial',
    currentPhase: null,
    failedPhase: 'phase8_brief',
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    phases: [
      {
        phase: 'phase3_understanding',
        label: 'Project Understanding',
        status: 'completed',
        attempts: 1,
        maxAttempts: 2,
        startedAt: now,
        completedAt: now,
        durationMs: 5000,
        errorCode: null,
        errorMessage: null,
        retryScheduledFor: null,
      },
      {
        phase: 'phase4_discovery',
        label: 'Requirement Discovery',
        status: 'completed',
        attempts: 1,
        maxAttempts: 2,
        startedAt: now,
        completedAt: now,
        durationMs: 12000,
        errorCode: null,
        errorMessage: null,
        retryScheduledFor: null,
      },
      {
        phase: 'phase5_verification',
        label: 'Evidence Verification',
        status: 'needs_review',
        attempts: 1,
        maxAttempts: 1,
        startedAt: now,
        completedAt: now,
        durationMs: 40,
        errorCode: null,
        errorMessage: null,
        retryScheduledFor: null,
      },
      {
        phase: 'phase6_refinement',
        label: 'Requirement Refinement',
        status: 'completed',
        attempts: 1,
        maxAttempts: 2,
        startedAt: now,
        completedAt: now,
        durationMs: 18000,
        errorCode: null,
        errorMessage: null,
        retryScheduledFor: null,
      },
      {
        phase: 'phase7_prioritisation',
        label: 'Prioritisation & Dependencies',
        status: 'completed',
        attempts: 1,
        maxAttempts: 2,
        startedAt: now,
        completedAt: now,
        durationMs: 10000,
        errorCode: null,
        errorMessage: null,
        retryScheduledFor: null,
      },
      {
        phase: 'phase8_brief',
        label: 'Structured Project Brief',
        status: 'failed',
        attempts: 1,
        maxAttempts: 2,
        startedAt: now,
        completedAt: now,
        durationMs: 900000,
        errorCode: 'PIPELINE_STEP_ABANDONED',
        errorMessage: 'The background workflow stopped before this phase completed.',
        retryScheduledFor: null,
      },
      {
        phase: 'phase9_delivery',
        label: 'Deliverables, Questions & DoD',
        status: 'pending',
        attempts: 0,
        maxAttempts: 2,
        startedAt: null,
        completedAt: null,
        durationMs: null,
        errorCode: null,
        errorMessage: null,
        retryScheduledFor: null,
      },
    ],
    results: {
      understanding: null,
      discovery: null,
      verification: null,
      refinement: null,
      prioritisation: null,
      brief: null,
      delivery: null,
    },
    ...overrides,
  };
}

describe('Pipeline recovery, stale polling guard & manual vs pipeline labeling', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it('recovers saved job, shows recovered badge & PIPELINE_STEP_ABANDONED, restores editor request, and clears without deleting D1', async () => {
    const user = userEvent.setup();
    const job = makeBakeryJob();
    window.localStorage.setItem('briefready.activePipelineJobId', job.jobId);

    const pipelineService: PipelineClientService = {
      start: vi.fn(),
      get: vi.fn().mockResolvedValue(job),
      resume: vi.fn(),
    };

    render(<App pipelineService={pipelineService} pipelinePollIntervalMs={50} />);

    // Recovery runs on mount and stops polling because status is 'partial'
    await waitFor(() => {
      expect(pipelineService.get).toHaveBeenCalledWith(job.jobId);
    });

    // Verify recovered Analysis view displays PipelineProgressPanel with PIPELINE_STEP_ABANDONED even before Phase 3 output is populated
    await waitFor(() => {
      expect(screen.getByText(/Recovered from previous session/i)).toBeInTheDocument();
    });
    expect(screen.getByText('PIPELINE_STEP_ABANDONED')).toBeInTheDocument();

    // Navigating back to Analyze Request restores original prompt clearly marked as recovered
    await user.click(screen.getByRole('button', { name: 'Analyze Request' }));
    await waitFor(() => {
      expect(screen.getByText(/Recovered previous analysis/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('textbox', { name: /Client Project Request/i })).toHaveValue(
      job.originalRequest,
    );

    await user.click(screen.getByRole('button', { name: /Clear \/ Start New Analysis/i }));
    expect(window.localStorage.getItem('briefready.activePipelineJobId')).toBeNull();
    expect(screen.getByRole('textbox', { name: /Client Project Request/i })).toHaveValue('');
    expect(screen.queryByText(/Recovered previous analysis/i)).not.toBeInTheDocument();
  });

  it('stops polling automatically when a recovered job is still marked running past 16 minutes', async () => {
    const staleIso = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    const staleJob = makeBakeryJob({
      status: 'running',
      currentPhase: 'phase8_brief',
      failedPhase: null,
      updatedAt: staleIso,
    });
    window.localStorage.setItem('briefready.activePipelineJobId', staleJob.jobId);

    const getSpy = vi.fn().mockResolvedValue(staleJob);
    const pipelineService: PipelineClientService = {
      start: vi.fn(),
      get: getSpy,
      resume: vi.fn(),
    };

    render(<App pipelineService={pipelineService} pipelinePollIntervalMs={30} />);

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledTimes(1);
    });
    // Wait longer than poll interval — must NOT keep polling!
    await new Promise((r) => setTimeout(r, 120));
    expect(getSpy).toHaveBeenCalledTimes(1);
  });

  it('renders accurate persisted progress (5 of 7 = 71%), recovered label, and PIPELINE_STEP_ABANDONED badge', () => {
    const job = makeBakeryJob();
    render(
      <PipelineProgressPanel
        job={job}
        isPolling={false}
        isRecovered
        error={null}
        onResume={vi.fn()}
        onStartNew={vi.fn()}
      />,
    );

    expect(
      screen.getByText(/Analysis Pipeline — 5 of 7 phases complete \(71%\)/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Recovered from previous session/i)).toBeInTheDocument();
    expect(screen.getByText('PIPELINE_STEP_ABANDONED')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Resume from Structured Project Brief/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Clear \/ Start New Analysis/i })).toBeInTheDocument();
  });

  it('distinguishes manual session-only results from pipeline-persisted results in Brief and Delivery panels', () => {
    const mockBrief: StructuredProjectBrief = {
      briefId: 'BRF-TEST-1',
      runId: 'job-1',
      sourceFingerprint: 'fp-1',
      contextFingerprint: 'fp-1',
      discoveryFingerprint: 'fp-1',
      verificationFingerprint: 'fp-1',
      refinementFingerprint: 'fp-1',
      prioritisationFingerprint: 'fp-1',
      overview: {
        projectName: 'Bakery Site',
        projectType: 'Web App',
        domain: 'Food & Retail',
        description: 'Cake shop website',
        primaryObjective: 'Online orders',
        intendedOutcome: null,
        keyStakeholders: [],
        primaryUsers: [],
      },
      executiveSummary: {
        title: 'Executive Summary',
        narrative: 'Summary',
        keyCapabilities: [],
        importantUnresolvedDecisions: [],
        traceability: { requirementIds: [], evidenceIds: [], sourceIds: [], basis: 'unknown' },
      },
      businessObjectives: [],
      scope: { inScope: [], outOfScope: [], notYetDecided: [] },
      functionalRequirements: [],
      nonFunctionalRequirements: [],
      usersAndStakeholders: [],
      userWorkflows: [],
      technicalConsiderations: [],
      dependenciesAndConstraints: { dependencies: [], constraints: [], note: '' },
      implementationPlan: { stages: [], note: '' },
      assumptionsAndDecisions: {
        confirmedInformation: [],
        inferredAssumptions: [],
        unresolvedDecisions: [],
        recommendations: [],
      },
      risksAndMitigations: [],
      acceptanceCriteria: [],
      summary: {
        sectionCount: 14,
        totalRequirements: 0,
        criticalAndHighCount: 0,
        unresolvedDecisionsCount: 0,
        itemsRequiringApproval: 0,
      },
      warnings: [],
      meta: {
        analysisMode: 'essential',
        provider: 'gemini',
        model: 'gemini-helium',
        promptVersion: '1.0.0',
        generatedAt: new Date().toISOString(),
        invalidReferencesRemoved: 0,
        duplicatesRemoved: 0,
      },
      isStale: false,
      staleReasons: [],
    };

    const { rerender } = render(
      <ProjectBriefPanel
        canGenerate
        missingPrerequisites={[]}
        briefReport={mockBrief}
        resultOrigin="manual"
        hasActivePipelineJob
        isGenerating={false}
        briefError={null}
        briefEdits={{}}
        removedBriefSections={{}}
        briefApprovalStatus="draft"
        onGenerate={vi.fn()}
        onUpdateSectionEdit={vi.fn()}
        onRestoreSection={vi.fn()}
        onToggleRemoveSection={vi.fn()}
        onSetApprovalStatus={vi.fn()}
        onNavigateToAnalysis={vi.fn()}
      />,
    );
    expect(screen.getByText(/Generated manually in this session/i)).toBeInTheDocument();

    rerender(
      <ProjectBriefPanel
        canGenerate
        missingPrerequisites={[]}
        briefReport={mockBrief}
        resultOrigin="pipeline"
        hasActivePipelineJob
        isGenerating={false}
        briefError={null}
        briefEdits={{}}
        removedBriefSections={{}}
        briefApprovalStatus="draft"
        onGenerate={vi.fn()}
        onUpdateSectionEdit={vi.fn()}
        onRestoreSection={vi.fn()}
        onToggleRemoveSection={vi.fn()}
        onSetApprovalStatus={vi.fn()}
        onNavigateToAnalysis={vi.fn()}
      />,
    );
    expect(screen.getByText(/Persisted in pipeline job/i)).toBeInTheDocument();

    const mockDelivery: ProjectDeliveryReport = {
      deliveryId: 'DEL-TEST-1',
      runId: 'job-1',
      sourceFingerprint: 'fp-1',
      contextFingerprint: 'fp-1',
      discoveryFingerprint: 'fp-1',
      verificationFingerprint: 'fp-1',
      refinementFingerprint: 'fp-1',
      prioritisationFingerprint: 'fp-1',
      briefFingerprint: 'fp-1',
      deliverables: [],
      duplicateDeliverables: [],
      questions: [],
      duplicateQuestions: [],
      definitionOfDone: [],
      traceability: [],
      summary: {
        totalDeliverables: 0,
        establishedDeliverables: 0,
        proposedDeliverables: 0,
        unresolvedDeliverables: 0,
        outOfScopeDeliverables: 0,
        totalQuestions: 0,
        criticalQuestions: 0,
        highQuestions: 0,
        blockingQuestions: 0,
        duplicateQuestionPairs: 0,
        totalDoDItems: 0,
        projectLevelDoD: 0,
        deliverableLevelDoD: 0,
        requirementLevelDoD: 0,
      },
      warnings: [],
      meta: {
        analysisMode: 'essential' as const,
        provider: 'gemini',
        model: 'gemini-helium',
        promptVersion: '1.0.0',
        generatedAt: new Date().toISOString(),
        invalidReferencesRemoved: 0,
        duplicatesFlagged: 0,
      },
      isStale: false,
      staleReasons: [],
      affectedGroups: [],
    };

    render(
      <ProjectDeliveryPanel
        report={mockDelivery}
        resultOrigin="manual"
        hasActivePipelineJob
        isGenerating={false}
        error={null}
        deliverableReviews={{}}
        questionReviews={{}}
        dodReviews={{}}
        onGenerate={vi.fn()}
        onUpdateDeliverableReview={vi.fn()}
        onUpdateQuestionReview={vi.fn()}
        onUpdateDoDReview={vi.fn()}
      />,
    );
    expect(screen.getByText(/Phase 9 progress reflects pipeline execution only/i)).toBeInTheDocument();
  });
});
