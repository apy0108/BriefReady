import type {
  ApprovalStatus,
  BriefApprovalStatus,
  BriefSectionEdit,
  DeliverableReviewState,
  DependencyApproval,
  DependencyApprovalStatus,
  DoDReviewState,
  DuplicateReviewAction,
  MoSCoWCategory,
  PipelineJob,
  PipelinePhaseId,
  PriorityApproval,
  PriorityApprovalStatus,
  ProjectDeliveryReport,
  ProjectUnderstandingData,
  QuestionReviewState,
  RequirementDiscoveryData,
  RequirementPrioritisationReport,
  RequirementPriority,
  RequirementRefinementReport,
  StructuredProjectBrief,
  TwoStageStatus,
  UserReviewDecision,
  VerificationAuditReport,
} from '@briefready/shared-types';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AnalysisService } from '@/services/analysis-service';
import {
  type EvidenceVerificationClientService,
  liveEvidenceVerificationService,
} from '@/services/evidence-verification-service';
import {
  liveRequirementPrioritisationService,
  type RequirementPrioritisationClientService,
} from '@/services/requirement-prioritisation-service';
import {
  liveRequirementRefinementService,
  type RequirementRefinementClientService,
} from '@/services/requirement-refinement-service';
import { mockAnalysisService } from '@/services/mock-analysis-service';
import {
  livePipelineService,
  type PipelineClientService,
} from '@/services/pipeline-service';
import {
  liveProjectBriefService,
  type ProjectBriefClientService,
} from '@/services/project-brief-service';
import {
  liveProjectDeliveryService,
  type ProjectDeliveryClientService,
} from '@/services/project-delivery-service';
import {
  liveProjectUnderstandingService,
  type ProjectUnderstandingService,
} from '@/services/project-understanding-service';
import {
  liveRequirementDiscoveryService,
  type RequirementDiscoveryService,
} from '@/services/requirement-discovery-service';
import type {
  AnalysisMode,
  BriefSectionKey,
  ClientQuestion,
  DefinitionOfDoneItem,
  Deliverable,
  ProjectAnalysis,
  ProjectBrief,
  WorkspaceSection,
} from '@/types/domain';

export interface LiveContextState {
  originalRequest: string;
  data: ProjectUnderstandingData;
}

export interface UseWorkspaceOptions {
  understandingService?: ProjectUnderstandingService;
  discoveryService?: RequirementDiscoveryService;
  verificationService?: EvidenceVerificationClientService;
  refinementService?: RequirementRefinementClientService;
  prioritisationService?: RequirementPrioritisationClientService;
  briefService?: ProjectBriefClientService;
  deliveryService?: ProjectDeliveryClientService;
  pipelineService?: PipelineClientService;
  pipelinePollIntervalMs?: number;
  mockService?: AnalysisService;
}

function makeRunId(): string {
  return `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useWorkspace(options: UseWorkspaceOptions = {}) {
  const understandingService = options.understandingService ?? liveProjectUnderstandingService;
  const discoveryService = options.discoveryService ?? liveRequirementDiscoveryService;
  const verificationService = options.verificationService ?? liveEvidenceVerificationService;
  const refinementService = options.refinementService ?? liveRequirementRefinementService;
  const prioritisationService =
    options.prioritisationService ?? liveRequirementPrioritisationService;
  const briefService = options.briefService ?? liveProjectBriefService;
  const deliveryService = options.deliveryService ?? liveProjectDeliveryService;
  const pipelineService = options.pipelineService ?? livePipelineService;
  const pipelinePollIntervalMs = options.pipelinePollIntervalMs ?? 1_500;
  const mockService = options.mockService ?? mockAnalysisService;

  const [activeSection, setActiveSection] = useState<WorkspaceSection>('analyze');
  const [rawRequest, setRawRequest] = useState('');
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('essential');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  // Two-stage live analysis state (Option A: independent Stage 1 & manual Stage 2 HTTP calls).
  // Snapshots remain separate so Stage 2 never discards Stage 1 findings or overwrites user edits.
  const [stageStatus, setStageStatus] = useState<TwoStageStatus>('idle');
  const [liveContext, setLiveContext] = useState<LiveContextState | null>(null);
  const [liveDiscovery, setLiveDiscovery] = useState<RequirementDiscoveryData | null>(null);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryError, setDiscoveryError] = useState<string | null>(null);

  // Phase 5 deterministic evidence verification state + separate user review decisions
  const [verificationReport, setVerificationReport] = useState<VerificationAuditReport | null>(
    null,
  );
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [reviewDecisions, setReviewDecisions] = useState<Record<string, UserReviewDecision>>({});
  const verificationInFlightRef = useRef(false);

  // Phase 6 requirement refinement state + separate human approval & user-edit overlays
  const [refinementReport, setRefinementReport] = useState<RequirementRefinementReport | null>(
    null,
  );
  const [isRefining, setIsRefining] = useState(false);
  const [refinementError, setRefinementError] = useState<string | null>(null);
  const [refinementApprovals, setRefinementApprovals] = useState<Record<string, ApprovalStatus>>(
    {},
  );
  const [refinementEdits, setRefinementEdits] = useState<Record<string, string>>({});
  const [duplicateDecisions, setDuplicateDecisions] = useState<
    Record<string, DuplicateReviewAction>
  >({});
  const refinementInFlightRef = useRef(false);

  // Phase 7 prioritisation & dependency analysis state + separate human overrides
  const [prioritisationReport, setPrioritisationReport] =
    useState<RequirementPrioritisationReport | null>(null);
  const [isPrioritising, setIsPrioritising] = useState(false);
  const [prioritisationError, setPrioritisationError] = useState<string | null>(null);
  const [priorityApprovals, setPriorityApprovals] = useState<Record<string, PriorityApproval>>({});
  const [dependencyApprovals, setDependencyApprovals] = useState<
    Record<string, DependencyApproval>
  >({});
  const [sequenceAccepted, setSequenceAccepted] = useState(false);
  const prioritisationInFlightRef = useRef(false);

  // Phase 8 structured project brief state + separate user edits & approval status
  const [briefReport, setBriefReport] = useState<StructuredProjectBrief | null>(null);
  const [isGeneratingBrief, setIsGeneratingBrief] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [briefEdits, setBriefEdits] = useState<Record<string, BriefSectionEdit>>({});
  const [removedBriefSections, setRemovedBriefSections] = useState<Record<string, boolean>>({});
  const [briefApprovalStatus, setBriefApprovalStatus] = useState<BriefApprovalStatus>('draft');
  const briefInFlightRef = useRef(false);

  // Phase 9 deliverables, client questions & Definition of Done state + review overlays
  const [deliveryReport, setDeliveryReport] = useState<ProjectDeliveryReport | null>(null);
  const [isGeneratingDelivery, setIsGeneratingDelivery] = useState(false);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [deliverableReviews, setDeliverableReviews] = useState<
    Record<string, DeliverableReviewState>
  >({});
  const [questionReviews, setQuestionReviews] = useState<Record<string, QuestionReviewState>>({});
  const [dodReviews, setDodReviews] = useState<Record<string, DoDReviewState>>({});
  const deliveryInFlightRef = useRef(false);

  // Asynchronous single-click pipeline job state (progressive polling + resume)
  const [pipelineJob, setPipelineJob] = useState<PipelineJob | null>(null);
  const [isPipelinePolling, setIsPipelinePolling] = useState(false);
  const [pipelineError, setPipelineError] = useState<string | null>(null);
  const [isRecoveredJob, setIsRecoveredJob] = useState(false);
  // Tracks whether Phase 8 / Phase 9 results currently shown came from D1 pipeline persistence
  // or a standalone session-only manual generation call.
  const [briefOrigin, setBriefOrigin] = useState<'pipeline' | 'manual' | null>(null);
  const [deliveryOrigin, setDeliveryOrigin] = useState<'pipeline' | 'manual' | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const discoveryInFlightRef = useRef(false);
  const activeRunIdRef = useRef<string | null>(null);
  const stage2AbortRef = useRef<AbortController | null>(null);

  // Phase 2 optional mock preview state
  const [sourceAnalysis, setSourceAnalysis] = useState<ProjectAnalysis | null>(null);
  const [brief, setBrief] = useState<ProjectBrief | null>(null);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [questions, setQuestions] = useState<ClientQuestion[]>([]);
  const [definitionOfDone, setDefinitionOfDone] = useState<DefinitionOfDoneItem[]>([]);

  const abortStage2 = useCallback(() => {
    if (stage2AbortRef.current) {
      stage2AbortRef.current.abort();
      stage2AbortRef.current = null;
    }
    discoveryInFlightRef.current = false;
    setIsDiscovering(false);
  }, []);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setIsPipelinePolling(false);
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  const hydrateFromPipelineJob = useCallback((job: PipelineJob) => {
    setPipelineJob(job);
    if (job.results.understanding) {
      setLiveContext({
        originalRequest: job.originalRequest,
        data: job.results.understanding,
      });
    }
    if (job.results.discovery) {
      setLiveDiscovery(job.results.discovery);
      setStageStatus('stage2_complete');
    } else if (job.results.understanding) {
      setStageStatus(job.status === 'partial' ? 'stage2_failed' : 'stage1_complete');
    }
    if (job.results.verification) setVerificationReport(job.results.verification);
    if (job.results.refinement) setRefinementReport(job.results.refinement);
    if (job.results.prioritisation) setPrioritisationReport(job.results.prioritisation);
    if (job.results.brief) {
      setBriefReport(job.results.brief);
      setBriefOrigin('pipeline');
    }
    if (job.results.delivery) {
      setDeliveryReport(job.results.delivery);
      setDeliveryOrigin('pipeline');
    }
  }, []);

  const isJobStaleForPolling = useCallback((job: PipelineJob): boolean => {
    if (job.status !== 'pending' && job.status !== 'running') return false;
    const updatedMs = Date.parse(job.updatedAt);
    if (!Number.isFinite(updatedMs)) return true;
    // Defensive client-side safeguard slightly past backend's 15-minute reconciliation window.
    return Date.now() - updatedMs >= 16 * 60 * 1000;
  }, []);

  const pollPipelineJobRef = useRef<((jobId: string) => Promise<void>) | null>(null);

  const pollPipelineJob = useCallback(
    async (jobId: string) => {
      try {
        const latest = await pipelineService.get(jobId);
        hydrateFromPipelineJob(latest);

        if (latest.status === 'pending' || latest.status === 'running') {
          if (isJobStaleForPolling(latest)) {
            stopPolling();
            setPipelineError(
              'Stopped polling because this pipeline job has stopped reporting progress for over 15 minutes. Earlier completed phases remain available — click Resume or Clear / Start New Analysis.',
            );
            return;
          }
          setIsPipelinePolling(true);
          pollTimerRef.current = setTimeout(() => {
            void pollPipelineJobRef.current?.(jobId);
          }, pipelinePollIntervalMs);
        } else {
          stopPolling();
        }
      } catch (err) {
        stopPolling();
        setPipelineError(
          err instanceof Error ? err.message : 'Unable to retrieve pipeline job status.',
        );
      }
    },
    [
      hydrateFromPipelineJob,
      isJobStaleForPolling,
      pipelinePollIntervalMs,
      pipelineService,
      stopPolling,
    ],
  );

  useEffect(() => {
    pollPipelineJobRef.current = pollPipelineJob;
  }, [pollPipelineJob]);

  // Recover active/last durable pipeline job across browser refreshes.
  const recoveredJobRef = useRef(false);
  useEffect(() => {
    if (recoveredJobRef.current || (options.understandingService && !options.pipelineService)) {
      return;
    }
    recoveredJobRef.current = true;
    let savedJobId: string | null;
    try {
      savedJobId = globalThis.localStorage?.getItem('briefready.activePipelineJobId') ?? null;
    } catch {
      savedJobId = null;
    }
    if (!savedJobId) return;

    void pipelineService
      .get(savedJobId)
      .then((job) => {
        activeRunIdRef.current = job.jobId;
        setRawRequest(job.originalRequest);
        setAnalysisMode(job.analysisMode);
        setIsRecoveredJob(true);
        hydrateFromPipelineJob(job);
        setActiveSection('analysis');
        if (job.status === 'pending' || job.status === 'running') {
          if (isJobStaleForPolling(job)) {
            stopPolling();
            setPipelineError(
              'This recovered pipeline job has stopped reporting progress for over 15 minutes. Earlier completed phases remain available — click Resume or Clear / Start New Analysis.',
            );
            return;
          }
          setIsPipelinePolling(true);
          pollTimerRef.current = setTimeout(() => {
            void pollPipelineJobRef.current?.(job.jobId);
          }, pipelinePollIntervalMs);
        } else {
          stopPolling();
        }
      })
      .catch(() => {
        try {
          globalThis.localStorage?.removeItem('briefready.activePipelineJobId');
        } catch {
          // Ignore storage errors.
        }
      });
  }, [
    hydrateFromPipelineJob,
    isJobStaleForPolling,
    options.pipelineService,
    options.understandingService,
    pipelinePollIntervalMs,
    pipelineService,
    stopPolling,
  ]);

  const clearActiveAnalysis = useCallback(() => {
    stopPolling();
    abortStage2();
    try {
      globalThis.localStorage?.removeItem('briefready.activePipelineJobId');
    } catch {
      // Ignore storage errors.
    }
    activeRunIdRef.current = null;
    setPipelineJob(null);
    setPipelineError(null);
    setIsRecoveredJob(false);
    setRawRequest('');
    setAnalysisError(null);
    setStageStatus('idle');
    setLiveContext(null);
    setLiveDiscovery(null);
    setDiscoveryError(null);
    setVerificationReport(null);
    setVerificationError(null);
    setReviewDecisions({});
    setRefinementReport(null);
    setRefinementError(null);
    setRefinementApprovals({});
    setRefinementEdits({});
    setDuplicateDecisions({});
    setPrioritisationReport(null);
    setPrioritisationError(null);
    setPriorityApprovals({});
    setDependencyApprovals({});
    setSequenceAccepted(false);
    setBriefReport(null);
    setBriefOrigin(null);
    setBriefError(null);
    setBriefEdits({});
    setRemovedBriefSections({});
    setBriefApprovalStatus('draft');
    setDeliveryReport(null);
    setDeliveryOrigin(null);
    setDeliveryError(null);
    setDeliverableReviews({});
    setQuestionReviews({});
    setDodReviews({});
    setSourceAnalysis(null);
    setBrief(null);
    setDeliverables([]);
    setQuestions([]);
    setDefinitionOfDone([]);
    setActiveSection('analyze');
  }, [abortStage2, stopPolling]);

  const runFullPipeline = useCallback(
    async (requestOverride?: string, modeOverride?: AnalysisMode) => {
      if (inFlightRef.current) return;
      stopPolling();
      abortStage2();

      const textToAnalyze = (requestOverride ?? rawRequest).trim();
      const modeToRun = modeOverride ?? analysisMode;

      inFlightRef.current = true;
      setIsAnalyzing(true);
      setAnalysisError(null);
      setPipelineError(null);

      try {
        const job = await pipelineService.start({
          originalRequest: textToAnalyze,
          analysisMode: modeToRun,
        });
        activeRunIdRef.current = job.jobId;
        setIsRecoveredJob(false);
        setLiveContext(null);
        setLiveDiscovery(null);
        setVerificationReport(null);
        setRefinementReport(null);
        setPrioritisationReport(null);
        setBriefReport(null);
        setBriefOrigin(null);
        setDeliveryReport(null);
        setDeliveryOrigin(null);
        setReviewDecisions({});
        setRefinementApprovals({});
        setRefinementEdits({});
        setDuplicateDecisions({});
        setPriorityApprovals({});
        setDependencyApprovals({});
        setSequenceAccepted(false);
        setBriefEdits({});
        setRemovedBriefSections({});
        setBriefApprovalStatus('draft');
        setDeliverableReviews({});
        setQuestionReviews({});
        setDodReviews({});
        hydrateFromPipelineJob(job);
        setActiveSection('analysis');

        if (job.status === 'pending' || job.status === 'running') {
          setIsPipelinePolling(true);
          pollTimerRef.current = setTimeout(() => {
            void pollPipelineJobRef.current?.(job.jobId);
          }, pipelinePollIntervalMs);
        }
        try {
          globalThis.localStorage?.setItem('briefready.activePipelineJobId', job.jobId);
        } catch {
          // Ignore storage errors (private browsing / restricted environments).
        }
      } catch (err) {
        setAnalysisError(
          err instanceof Error ? err.message : 'Unable to start analysis pipeline.',
        );
      } finally {
        inFlightRef.current = false;
        setIsAnalyzing(false);
      }
    },
    [
      abortStage2,
      analysisMode,
      hydrateFromPipelineJob,
      pipelinePollIntervalMs,
      pipelineService,
      rawRequest,
      stopPolling,
    ],
  );

  const resumePipeline = useCallback(
    async (fromPhase?: PipelinePhaseId) => {
      if (!pipelineJob || isPipelinePolling) return;
      setPipelineError(null);
      try {
        const resumed = await pipelineService.resume(pipelineJob.jobId, {
          expectedSourceFingerprint: pipelineJob.sourceFingerprint,
          fromPhase,
        });
        hydrateFromPipelineJob(resumed);
        if (resumed.status === 'pending' || resumed.status === 'running') {
          setIsPipelinePolling(true);
          pollTimerRef.current = setTimeout(() => {
            void pollPipelineJob(resumed.jobId);
          }, pipelinePollIntervalMs);
        }
      } catch (err) {
        setPipelineError(
          err instanceof Error ? err.message : 'Unable to resume analysis pipeline.',
        );
      }
    },
    [
      hydrateFromPipelineJob,
      isPipelinePolling,
      pipelineJob,
      pipelinePollIntervalMs,
      pipelineService,
      pollPipelineJob,
    ],
  );

  const setIssueReviewDecision = useCallback((issueId: string, decision: UserReviewDecision) => {
    // Kept strictly separate from deterministic verificationReport results.
    setReviewDecisions((current) => ({ ...current, [issueId]: decision }));
  }, []);

  const runEvidenceVerification = useCallback(async () => {
    if (!liveContext || !liveDiscovery || verificationInFlightRef.current) return;

    verificationInFlightRef.current = true;
    setIsVerifying(true);
    setVerificationError(null);

    try {
      const report = await verificationService.verify({
        originalRequest: liveContext.originalRequest,
        projectContext: liveContext.data.projectContext,
        discoveryData: liveDiscovery,
        runId: activeRunIdRef.current ?? undefined,
      });
      setVerificationReport(report);
    } catch (err) {
      setVerificationError(
        err instanceof Error ? err.message : 'Unable to verify evidence traceability.',
      );
    } finally {
      verificationInFlightRef.current = false;
      setIsVerifying(false);
    }
  }, [liveContext, liveDiscovery, verificationService]);

  const effectiveVerificationReport = useMemo<VerificationAuditReport | null>(() => {
    if (!verificationReport || !liveContext) return verificationReport;
    const currentFingerprint = computeSourceFingerprint(liveContext.originalRequest);
    if (verificationReport.sourceFingerprint !== currentFingerprint) {
      return { ...verificationReport, isStale: true };
    }
    return verificationReport;
  }, [liveContext, verificationReport]);

  const setRefinementApproval = useCallback((refId: string, status: ApprovalStatus) => {
    setRefinementApprovals((current) => ({ ...current, [refId]: status }));
  }, []);

  const setRefinementEdit = useCallback((refId: string, description: string) => {
    setRefinementEdits((current) => ({ ...current, [refId]: description }));
  }, []);

  const setDuplicateDecision = useCallback((dupId: string, action: DuplicateReviewAction) => {
    setDuplicateDecisions((current) => ({ ...current, [dupId]: action }));
  }, []);

  const runRequirementRefinement = useCallback(async () => {
    if (
      !liveContext ||
      !liveDiscovery ||
      !effectiveVerificationReport ||
      refinementInFlightRef.current
    ) {
      return;
    }

    refinementInFlightRef.current = true;
    setIsRefining(true);
    setRefinementError(null);

    try {
      const report = await refinementService.refine({
        originalRequest: liveContext.originalRequest,
        projectContext: liveContext.data.projectContext,
        discoveryData: liveDiscovery,
        verificationReport: effectiveVerificationReport,
        analysisMode: liveContext.data.meta.analysisMode,
        runId: activeRunIdRef.current ?? undefined,
      });
      setRefinementReport(report);
    } catch (err) {
      setRefinementError(
        err instanceof Error ? err.message : 'Unable to refine project requirements.',
      );
    } finally {
      refinementInFlightRef.current = false;
      setIsRefining(false);
    }
  }, [effectiveVerificationReport, liveContext, liveDiscovery, refinementService]);

  const effectiveRefinementReport = useMemo<RequirementRefinementReport | null>(() => {
    if (!refinementReport || !liveContext || !effectiveVerificationReport) {
      return refinementReport;
    }
    const currentSourceFp = computeSourceFingerprint(liveContext.originalRequest);
    const currentVerificationFp = computeSourceFingerprint(
      `${effectiveVerificationReport.sourceFingerprint}:${effectiveVerificationReport.summary.totalRequirementsChecked}:${effectiveVerificationReport.summary.verified}:${effectiveVerificationReport.summary.invalid}`,
    );
    if (
      refinementReport.sourceFingerprint !== currentSourceFp ||
      refinementReport.verificationFingerprint !== currentVerificationFp
    ) {
      return { ...refinementReport, isStale: true };
    }
    return refinementReport;
  }, [effectiveVerificationReport, liveContext, refinementReport]);

  const setPriorityApproval = useCallback(
    (
      requirementId: string,
      patch: {
        status: PriorityApprovalStatus;
        selectedPriority?: RequirementPriority;
        selectedMoSCoW?: MoSCoWCategory;
        rationale?: string;
      },
    ) => {
      setPriorityApprovals((current) => ({
        ...current,
        [requirementId]: {
          requirementId,
          ...current[requirementId],
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [],
  );

  const setDependencyApproval = useCallback(
    (dependencyId: string, status: DependencyApprovalStatus, rationale?: string) => {
      setDependencyApprovals((current) => ({
        ...current,
        [dependencyId]: {
          dependencyId,
          status,
          rationale,
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [],
  );

  const runRequirementPrioritisation = useCallback(async () => {
    if (
      !liveContext ||
      !liveDiscovery ||
      !effectiveVerificationReport ||
      !effectiveRefinementReport ||
      prioritisationInFlightRef.current
    ) {
      return;
    }

    prioritisationInFlightRef.current = true;
    setIsPrioritising(true);
    setPrioritisationError(null);

    try {
      const report = await prioritisationService.prioritise({
        originalRequest: liveContext.originalRequest,
        projectContext: liveContext.data.projectContext,
        discoveryData: liveDiscovery,
        verificationReport: effectiveVerificationReport,
        refinementReport: effectiveRefinementReport,
        analysisMode: liveContext.data.meta.analysisMode,
        runId: activeRunIdRef.current ?? undefined,
      });
      setPrioritisationReport(report);
    } catch (err) {
      setPrioritisationError(
        err instanceof Error ? err.message : 'Unable to prioritise project requirements.',
      );
    } finally {
      prioritisationInFlightRef.current = false;
      setIsPrioritising(false);
    }
  }, [
    effectiveRefinementReport,
    effectiveVerificationReport,
    liveContext,
    liveDiscovery,
    prioritisationService,
  ]);

  const effectivePrioritisationReport = useMemo<RequirementPrioritisationReport | null>(() => {
    if (
      !prioritisationReport ||
      !liveContext ||
      !effectiveVerificationReport ||
      !effectiveRefinementReport
    ) {
      return prioritisationReport;
    }
    const currentSourceFp = computeSourceFingerprint(liveContext.originalRequest);
    const currentRefinementFp = computeSourceFingerprint(
      `${effectiveRefinementReport.sourceFingerprint}:${effectiveRefinementReport.summary.totalAssessed}:${effectiveRefinementReport.meta.refinedAt}`,
    );
    if (
      prioritisationReport.sourceFingerprint !== currentSourceFp ||
      prioritisationReport.verificationFingerprint !== effectiveVerificationReport.sourceFingerprint ||
      prioritisationReport.refinementFingerprint !== currentRefinementFp
    ) {
      return { ...prioritisationReport, isStale: true };
    }
    return prioritisationReport;
  }, [effectiveRefinementReport, effectiveVerificationReport, liveContext, prioritisationReport]);

  const updateBriefSectionEdit = useCallback(
    (sectionKey: string, patch: Partial<Omit<BriefSectionEdit, 'updatedAt'>>) => {
      setBriefEdits((current) => ({
        ...current,
        [sectionKey]: {
          ...current[sectionKey],
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [],
  );

  const restoreBriefSection = useCallback((sectionKey: string) => {
    setBriefEdits((current) => {
      const next = { ...current };
      delete next[sectionKey];
      return next;
    });
  }, []);

  const toggleRemoveBriefSection = useCallback((sectionKey: string) => {
    setRemovedBriefSections((current) => ({
      ...current,
      [sectionKey]: !current[sectionKey],
    }));
  }, []);

  const runGenerateProjectBrief = useCallback(async () => {
    if (
      !liveContext ||
      !liveDiscovery ||
      !effectiveVerificationReport ||
      !effectiveRefinementReport ||
      !effectivePrioritisationReport ||
      briefInFlightRef.current
    ) {
      return;
    }

    briefInFlightRef.current = true;
    setIsGeneratingBrief(true);
    setBriefError(null);

    try {
      const report = await briefService.generate({
        originalRequest: liveContext.originalRequest,
        projectContext: liveContext.data.projectContext,
        discoveryData: liveDiscovery,
        verificationReport: effectiveVerificationReport,
        refinementReport: effectiveRefinementReport,
        prioritisationReport: effectivePrioritisationReport,
        approvalOverrides:
          Object.keys(refinementApprovals).length > 0 ? refinementApprovals : undefined,
        analysisMode: liveContext.data.meta.analysisMode,
        runId: activeRunIdRef.current ?? undefined,
      });
      setBriefReport(report);
      setBriefOrigin('manual');
      // Preserve briefEdits across regenerations; never silently auto-approve.
      setBriefApprovalStatus((current) => (current === 'approved' ? 'needs_review' : current));
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : 'Unable to generate structured project brief.',
      );
    } finally {
      briefInFlightRef.current = false;
      setIsGeneratingBrief(false);
    }
  }, [
    briefService,
    effectivePrioritisationReport,
    effectiveRefinementReport,
    effectiveVerificationReport,
    liveContext,
    liveDiscovery,
    refinementApprovals,
  ]);

  const effectiveBriefReport = useMemo<StructuredProjectBrief | null>(() => {
    if (!briefReport || !liveContext) return briefReport;

    const staleReasons: string[] = [];
    if (briefReport.sourceFingerprint !== computeSourceFingerprint(liveContext.originalRequest)) {
      staleReasons.push('Original client request changed.');
    }
    if (
      briefReport.contextFingerprint !==
      computeSourceFingerprint(JSON.stringify(liveContext.data.projectContext))
    ) {
      staleReasons.push('Phase 3 project context changed.');
    }
    if (
      liveDiscovery &&
      briefReport.discoveryFingerprint !== computeSourceFingerprint(JSON.stringify(liveDiscovery))
    ) {
      staleReasons.push('Phase 4 requirement discovery changed.');
    }
    if (
      effectiveVerificationReport &&
      briefReport.verificationFingerprint !==
        computeSourceFingerprint(JSON.stringify(effectiveVerificationReport))
    ) {
      staleReasons.push('Phase 5 evidence verification changed.');
    }
    if (
      effectiveRefinementReport &&
      briefReport.refinementFingerprint !==
        computeSourceFingerprint(JSON.stringify(effectiveRefinementReport))
    ) {
      staleReasons.push('Phase 6 requirement refinement changed.');
    }
    if (
      effectivePrioritisationReport &&
      briefReport.prioritisationFingerprint !==
        computeSourceFingerprint(JSON.stringify(effectivePrioritisationReport))
    ) {
      staleReasons.push('Phase 7 prioritisation & dependency analysis changed.');
    }

    if (staleReasons.length > 0) {
      return {
        ...briefReport,
        isStale: true,
        staleReasons,
      };
    }

    return briefReport;
  }, [
    briefReport,
    effectivePrioritisationReport,
    effectiveRefinementReport,
    effectiveVerificationReport,
    liveContext,
    liveDiscovery,
  ]);

  const updateDeliverableReview = useCallback(
    (deliverableId: string, patch: Partial<Omit<DeliverableReviewState, 'updatedAt'>>) => {
      setDeliverableReviews((current) => ({
        ...current,
        [deliverableId]: {
          ...current[deliverableId],
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [],
  );

  const updateQuestionReview = useCallback(
    (questionId: string, patch: Partial<Omit<QuestionReviewState, 'updatedAt'>>) => {
      setQuestionReviews((current) => ({
        ...current,
        [questionId]: {
          ...current[questionId],
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [],
  );

  const updateDoDReview = useCallback(
    (dodItemId: string, patch: Partial<Omit<DoDReviewState, 'updatedAt'>>) => {
      setDodReviews((current) => ({
        ...current,
        [dodItemId]: {
          ...current[dodItemId],
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [],
  );

  const runGenerateProjectDelivery = useCallback(async () => {
    if (
      !liveContext ||
      !liveDiscovery ||
      !effectiveVerificationReport ||
      !effectiveRefinementReport ||
      !effectivePrioritisationReport ||
      !effectiveBriefReport ||
      deliveryInFlightRef.current
    ) {
      return;
    }

    deliveryInFlightRef.current = true;
    setIsGeneratingDelivery(true);
    setDeliveryError(null);

    try {
      const report = await deliveryService.generate({
        originalRequest: liveContext.originalRequest,
        projectContext: liveContext.data.projectContext,
        discoveryData: liveDiscovery,
        verificationReport: effectiveVerificationReport,
        refinementReport: effectiveRefinementReport,
        prioritisationReport: effectivePrioritisationReport,
        projectBrief: effectiveBriefReport,
        analysisMode: liveContext.data.meta.analysisMode,
        runId: activeRunIdRef.current ?? undefined,
      });
      setDeliveryReport(report);
      setDeliveryOrigin('manual');
      // Preserve deliverableReviews, questionReviews, and dodReviews across regenerations.
    } catch (err) {
      setDeliveryError(
        err instanceof Error ? err.message : 'Unable to generate project delivery plan.',
      );
    } finally {
      deliveryInFlightRef.current = false;
      setIsGeneratingDelivery(false);
    }
  }, [
    deliveryService,
    effectiveBriefReport,
    effectivePrioritisationReport,
    effectiveRefinementReport,
    effectiveVerificationReport,
    liveContext,
    liveDiscovery,
  ]);

  const effectiveDeliveryReport = useMemo<ProjectDeliveryReport | null>(() => {
    if (!deliveryReport || !liveContext) return deliveryReport;

    const staleReasons: string[] = [];
    const affected = new Set<'deliverables' | 'questions' | 'dod'>();

    if (deliveryReport.sourceFingerprint !== computeSourceFingerprint(liveContext.originalRequest)) {
      staleReasons.push('Original client request changed.');
      affected.add('deliverables');
      affected.add('questions');
      affected.add('dod');
    }
    if (
      deliveryReport.contextFingerprint !==
      computeSourceFingerprint(JSON.stringify(liveContext.data.projectContext))
    ) {
      staleReasons.push('Phase 3 project context changed.');
      affected.add('questions');
    }
    if (
      liveDiscovery &&
      deliveryReport.discoveryFingerprint !== computeSourceFingerprint(JSON.stringify(liveDiscovery))
    ) {
      staleReasons.push('Phase 4 requirement discovery changed.');
      affected.add('deliverables');
      affected.add('questions');
      affected.add('dod');
    }
    if (
      effectiveVerificationReport &&
      deliveryReport.verificationFingerprint !==
        computeSourceFingerprint(JSON.stringify(effectiveVerificationReport))
    ) {
      staleReasons.push('Phase 5 evidence verification changed.');
      affected.add('deliverables');
      affected.add('questions');
    }
    if (
      effectiveRefinementReport &&
      deliveryReport.refinementFingerprint !==
        computeSourceFingerprint(JSON.stringify(effectiveRefinementReport))
    ) {
      staleReasons.push('Phase 6 requirement refinement changed.');
      affected.add('deliverables');
      affected.add('questions');
      affected.add('dod');
    }
    if (
      effectivePrioritisationReport &&
      deliveryReport.prioritisationFingerprint !==
        computeSourceFingerprint(JSON.stringify(effectivePrioritisationReport))
    ) {
      staleReasons.push('Phase 7 prioritisation & dependency analysis changed.');
      affected.add('deliverables');
      affected.add('questions');
      affected.add('dod');
    }
    if (
      effectiveBriefReport &&
      deliveryReport.briefFingerprint !==
        computeSourceFingerprint(JSON.stringify(effectiveBriefReport))
    ) {
      staleReasons.push('Phase 8 project brief changed.');
      affected.add('deliverables');
      affected.add('questions');
      affected.add('dod');
    }

    if (staleReasons.length > 0) {
      return {
        ...deliveryReport,
        isStale: true,
        staleReasons,
        affectedGroups: Array.from(affected),
      };
    }

    return deliveryReport;
  }, [
    deliveryReport,
    effectiveBriefReport,
    effectivePrioritisationReport,
    effectiveRefinementReport,
    effectiveVerificationReport,
    liveContext,
    liveDiscovery,
  ]);

  const runAnalysis = useCallback(
    async (requestOverride?: string, modeOverride?: AnalysisMode) => {
      if (inFlightRef.current) return;

      const textToAnalyze = (requestOverride ?? rawRequest).trim();
      const modeToRun = modeOverride ?? analysisMode;

      // Cancel any prior Stage 2 background request belonging to an earlier submission.
      abortStage2();
      const runId = makeRunId();
      activeRunIdRef.current = runId;

      inFlightRef.current = true;
      setIsAnalyzing(true);
      setAnalysisError(null);
      setStageStatus('stage1_running');

      try {
        const result = await understandingService.understand({
          projectRequest: textToAnalyze,
          analysisMode: modeToRun,
        });

        // Ignore if a newer run superseded this one.
        if (activeRunIdRef.current !== runId) return;

        setLiveContext({
          originalRequest: textToAnalyze,
          data: result,
        });
        setLiveDiscovery(null);
        setDiscoveryError(null);
        setVerificationReport(null);
        setVerificationError(null);
        setReviewDecisions({});
        setRefinementReport(null);
        setRefinementError(null);
        setRefinementApprovals({});
        setRefinementEdits({});
        setDuplicateDecisions({});
        setPrioritisationReport(null);
        setPrioritisationError(null);
        setPriorityApprovals({});
        setDependencyApprovals({});
        setSequenceAccepted(false);
        setBriefReport(null);
        setBriefError(null);
        setBriefEdits({});
        setRemovedBriefSections({});
        setBriefApprovalStatus('draft');
        setDeliveryReport(null);
        setDeliveryError(null);
        setDeliverableReviews({});
        setQuestionReviews({});
        setDodReviews({});
        setStageStatus('stage1_complete');
        // Clear any previous demo preview so live context never shows stale mock counts.
        setSourceAnalysis(null);
        setBrief(null);
        setDeliverables([]);
        setQuestions([]);
        setDefinitionOfDone([]);
        setActiveSection('analysis');
      } catch (err) {
        if (activeRunIdRef.current !== runId) return;
        setAnalysisError(
          err instanceof Error ? err.message : 'Unable to understand project request.',
        );
        setStageStatus(liveContext ? 'stage1_complete' : 'idle');
      } finally {
        if (activeRunIdRef.current === runId) {
          inFlightRef.current = false;
          setIsAnalyzing(false);
        }
      }
    },
    [abortStage2, analysisMode, liveContext, rawRequest, understandingService],
  );

  const runDemoPreview = useCallback(
    async (requestOverride?: string, modeOverride?: AnalysisMode) => {
      if (inFlightRef.current) return;

      abortStage2();
      activeRunIdRef.current = null;
      const textToAnalyze = requestOverride ?? rawRequest;
      const modeToRun = modeOverride ?? analysisMode;

      inFlightRef.current = true;
      setIsAnalyzing(true);
      setAnalysisError(null);

      try {
        const result = await mockService.analyze({
          rawRequest: textToAnalyze,
          mode: modeToRun,
        });

        setLiveContext(null);
        setLiveDiscovery(null);
        setDiscoveryError(null);
        setStageStatus('idle');
        setSourceAnalysis(result);
        setBrief(structuredClone(result.brief));
        setDeliverables(structuredClone(result.deliverables));
        setQuestions(structuredClone(result.clientQuestions));
        setDefinitionOfDone(structuredClone(result.definitionOfDone));
        setActiveSection('analysis');
      } catch (err) {
        setAnalysisError(err instanceof Error ? err.message : 'Unable to load demo preview.');
      } finally {
        inFlightRef.current = false;
        setIsAnalyzing(false);
      }
    },
    [abortStage2, analysisMode, mockService, rawRequest],
  );

  const runRequirementDiscovery = useCallback(async () => {
    if (!liveContext || discoveryInFlightRef.current) return;

    const runId = activeRunIdRef.current;
    const controller = new AbortController();
    stage2AbortRef.current = controller;
    discoveryInFlightRef.current = true;
    setIsDiscovering(true);
    setDiscoveryError(null);
    setStageStatus('stage2_running');

    try {
      const result = await discoveryService.discover(
        {
          originalRequest: liveContext.originalRequest,
          projectContext: liveContext.data.projectContext,
          analysisMode: liveContext.data.meta.analysisMode,
        },
        controller.signal,
      );

      // Ignore stale responses if the user started a new run or cancelled.
      if (controller.signal.aborted || activeRunIdRef.current !== runId) {
        return;
      }

      setLiveDiscovery(result);
      setVerificationReport(null);
      setVerificationError(null);
      setReviewDecisions({});
      setRefinementReport(null);
      setRefinementError(null);
      setRefinementApprovals({});
      setRefinementEdits({});
      setDuplicateDecisions({});
      setPrioritisationReport(null);
      setPrioritisationError(null);
      setPriorityApprovals({});
      setDependencyApprovals({});
      setSequenceAccepted(false);
      setBriefReport(null);
      setBriefError(null);
      setBriefEdits({});
      setRemovedBriefSections({});
      setBriefApprovalStatus('draft');
      setDeliveryReport(null);
      setDeliveryError(null);
      setDeliverableReviews({});
      setQuestionReviews({});
      setDodReviews({});
      setStageStatus('stage2_complete');
    } catch (err) {
      if (controller.signal.aborted || activeRunIdRef.current !== runId) {
        return;
      }
      // Keep Stage 1 preliminary context completely intact on Stage 2 failure.
      setDiscoveryError(
        err instanceof Error ? err.message : 'Unable to complete deep analysis.',
      );
      setStageStatus('stage2_failed');
    } finally {
      if (stage2AbortRef.current === controller) {
        stage2AbortRef.current = null;
        discoveryInFlightRef.current = false;
        setIsDiscovering(false);
      }
    }
  }, [discoveryService, liveContext]);

  const updateBriefSection = useCallback((key: BriefSectionKey, content: string) => {
    setBrief((current) => {
      if (!current) return current;
      return {
        ...current,
        [key]: {
          ...current[key],
          content,
          isEdited: true,
        },
      };
    });
  }, []);

  const resetBrief = useCallback(() => {
    if (!sourceAnalysis) return;
    setBrief(structuredClone(sourceAnalysis.brief));
  }, [sourceAnalysis]);

  const toggleDeliverable = useCallback((id: string) => {
    setDeliverables((current) =>
      current.map((item) =>
        item.id === id
          ? { ...item, status: item.status === 'complete' ? 'pending' : 'complete' }
          : item,
      ),
    );
  }, []);

  const updateDeliverable = useCallback(
    (id: string, patch: Pick<Deliverable, 'title' | 'description' | 'priority'>) => {
      setDeliverables((current) =>
        current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
    },
    [],
  );

  const addDeliverable = useCallback(
    (input: Pick<Deliverable, 'title' | 'description' | 'priority' | 'relatedRequirementId'>) => {
      const next: Deliverable = {
        id: `MAN-DEL-${Date.now()}`,
        title: input.title,
        description: input.description,
        priority: input.priority,
        relatedRequirementId: input.relatedRequirementId,
        status: 'pending',
        sourceLabel: 'suggested',
        isManual: true,
      };
      setDeliverables((current) => [...current, next]);
    },
    [],
  );

  const removeDeliverable = useCallback((id: string) => {
    setDeliverables((current) => current.filter((item) => item.id !== id));
  }, []);

  const updateQuestion = useCallback(
    (id: string, patch: Pick<ClientQuestion, 'question' | 'reason' | 'priority'>) => {
      setQuestions((current) =>
        current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
    },
    [],
  );

  const addQuestion = useCallback(
    (input: Pick<ClientQuestion, 'question' | 'reason' | 'priority' | 'relatedRequirementId'>) => {
      const next: ClientQuestion = {
        id: `MAN-Q-${Date.now()}`,
        question: input.question,
        reason: input.reason,
        priority: input.priority,
        relatedRequirementId: input.relatedRequirementId,
        isManual: true,
      };
      setQuestions((current) => [next, ...current]);
    },
    [],
  );

  const removeQuestion = useCallback((id: string) => {
    setQuestions((current) => current.filter((item) => item.id !== id));
  }, []);

  const toggleDodItem = useCallback((id: string) => {
    setDefinitionOfDone((current) =>
      current.map((item) =>
        item.id === id
          ? { ...item, status: item.status === 'complete' ? 'pending' : 'complete' }
          : item,
      ),
    );
  }, []);

  const updateDodItem = useCallback(
    (
      id: string,
      patch: Pick<DefinitionOfDoneItem, 'description' | 'verificationMethod' | 'label'>,
    ) => {
      setDefinitionOfDone((current) =>
        current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
    },
    [],
  );

  const addDodItem = useCallback(
    (
      input: Pick<
        DefinitionOfDoneItem,
        'description' | 'verificationMethod' | 'relatedRequirementId' | 'label'
      >,
    ) => {
      const next: DefinitionOfDoneItem = {
        id: `MAN-DOD-${Date.now()}`,
        description: input.description,
        verificationMethod: input.verificationMethod,
        relatedRequirementId: input.relatedRequirementId,
        label: input.label,
        status: 'pending',
        isManual: true,
      };
      setDefinitionOfDone((current) => [...current, next]);
    },
    [],
  );

  const removeDodItem = useCallback((id: string) => {
    setDefinitionOfDone((current) => current.filter((item) => item.id !== id));
  }, []);

  return {
    activeSection,
    setActiveSection,
    rawRequest,
    setRawRequest,
    analysisMode,
    setAnalysisMode,
    isAnalyzing,
    analysisError,
    setAnalysisError,
    stageStatus,
    liveContext,
    liveDiscovery,
    isDiscovering,
    discoveryError,
    verificationReport: effectiveVerificationReport,
    isVerifying,
    verificationError,
    reviewDecisions,
    setIssueReviewDecision,
    runEvidenceVerification,
    refinementReport: effectiveRefinementReport,
    isRefining,
    refinementError,
    refinementApprovals,
    refinementEdits,
    duplicateDecisions,
    setRefinementApproval,
    setRefinementEdit,
    setDuplicateDecision,
    runRequirementRefinement,
    prioritisationReport: effectivePrioritisationReport,
    isPrioritising,
    prioritisationError,
    priorityApprovals,
    dependencyApprovals,
    sequenceAccepted,
    setSequenceAccepted,
    setPriorityApproval,
    setDependencyApproval,
    runRequirementPrioritisation,
    briefReport: effectiveBriefReport,
    briefOrigin,
    isGeneratingBrief,
    briefError,
    briefEdits,
    removedBriefSections,
    briefApprovalStatus,
    runGenerateProjectBrief,
    updateBriefSectionEdit,
    restoreBriefSection,
    toggleRemoveBriefSection,
    setBriefApprovalStatus,
    deliveryReport: effectiveDeliveryReport,
    deliveryOrigin,
    isGeneratingDelivery,
    deliveryError,
    deliverableReviews,
    questionReviews,
    dodReviews,
    runGenerateProjectDelivery,
    updateDeliverableReview,
    updateQuestionReview,
    updateDoDReview,
    pipelineJob,
    isRecoveredJob,
    isPipelinePolling,
    pipelineError,
    runFullPipeline,
    resumePipeline,
    clearActiveAnalysis,
    sourceAnalysis,
    brief,
    deliverables,
    questions,
    definitionOfDone,
    runAnalysis,
    runRequirementDiscovery,
    runDemoPreview,
    updateBriefSection,
    resetBrief,
    toggleDeliverable,
    updateDeliverable,
    addDeliverable,
    removeDeliverable,
    updateQuestion,
    addQuestion,
    removeQuestion,
    toggleDodItem,
    updateDodItem,
    addDodItem,
    removeDodItem,
  };
}
