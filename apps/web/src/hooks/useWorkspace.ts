import type {
  ProjectUnderstandingData,
  RequirementDiscoveryData,
  TwoStageStatus,
} from '@briefready/shared-types';
import { useCallback, useRef, useState } from 'react';
import type { AnalysisService } from '@/services/analysis-service';
import { mockAnalysisService } from '@/services/mock-analysis-service';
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

export interface UserEditEntry {
  value: string;
  updatedAt: string;
}

export interface UseWorkspaceOptions {
  understandingService?: ProjectUnderstandingService;
  discoveryService?: RequirementDiscoveryService;
  mockService?: AnalysisService;
}

function makeRunId(): string {
  return `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useWorkspace(options: UseWorkspaceOptions = {}) {
  const understandingService = options.understandingService ?? liveProjectUnderstandingService;
  const discoveryService = options.discoveryService ?? liveRequirementDiscoveryService;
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
  const [userEdits, setUserEdits] = useState<Record<string, UserEditEntry>>({});
  const [deepEditNotices, setDeepEditNotices] = useState<string[]>([]);

  const discoveryInFlightRef = useRef(false);
  const activeRunIdRef = useRef<string | null>(null);
  const stage2AbortRef = useRef<AbortController | null>(null);
  const userEditsRef = useRef<Record<string, UserEditEntry>>({});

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

  const updateUserEdit = useCallback((key: string, value: string) => {
    const entry: UserEditEntry = {
      value,
      updatedAt: new Date().toISOString(),
    };
    setUserEdits((current) => {
      const next = { ...current, [key]: entry };
      userEditsRef.current = next;
      return next;
    });
  }, []);

  const clearUserEdit = useCallback((key: string) => {
    setUserEdits((current) => {
      const next = { ...current };
      delete next[key];
      userEditsRef.current = next;
      return next;
    });
  }, []);

  const dismissDeepEditNotices = useCallback(() => {
    setDeepEditNotices([]);
  }, []);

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
        setUserEdits({});
        userEditsRef.current = {};
        setDeepEditNotices([]);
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
        setUserEdits({});
        userEditsRef.current = {};
        setDeepEditNotices([]);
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
      setStageStatus('stage2_complete');

      // Preserve all user edits made while Stage 2 was running and surface non-destructive notices.
      const editedKeys = Object.keys(userEditsRef.current);
      if (editedKeys.length > 0) {
        setDeepEditNotices(
          editedKeys.map(
            (key) => `Your edit to "${key}" was preserved while deep analysis completed.`,
          ),
        );
      } else {
        setDeepEditNotices([]);
      }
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
    userEdits,
    deepEditNotices,
    updateUserEdit,
    clearUserEdit,
    dismissDeepEditNotices,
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
