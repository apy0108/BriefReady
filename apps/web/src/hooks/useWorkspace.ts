import { useCallback, useState } from 'react';
import type { AnalysisService } from '@/services/analysis-service';
import { mockAnalysisService } from '@/services/mock-analysis-service';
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

export function useWorkspace(service: AnalysisService = mockAnalysisService) {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('analyze');
  const [rawRequest, setRawRequest] = useState('');
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('essential');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [sourceAnalysis, setSourceAnalysis] = useState<ProjectAnalysis | null>(null);
  const [brief, setBrief] = useState<ProjectBrief | null>(null);
  const [deliverables, setDeliverables] = useState<Deliverable[]>([]);
  const [questions, setQuestions] = useState<ClientQuestion[]>([]);
  const [definitionOfDone, setDefinitionOfDone] = useState<DefinitionOfDoneItem[]>([]);

  const runAnalysis = useCallback(
    async (requestOverride?: string, modeOverride?: AnalysisMode) => {
      const textToAnalyze = requestOverride ?? rawRequest;
      const modeToRun = modeOverride ?? analysisMode;

      setIsAnalyzing(true);
      setAnalysisError(null);

      try {
        const result = await service.analyze({
          rawRequest: textToAnalyze,
          mode: modeToRun,
        });

        setSourceAnalysis(result);
        setBrief(structuredClone(result.brief));
        setDeliverables(structuredClone(result.deliverables));
        setQuestions(structuredClone(result.clientQuestions));
        setDefinitionOfDone(structuredClone(result.definitionOfDone));
        setActiveSection('analysis');
      } catch (err) {
        setAnalysisError(err instanceof Error ? err.message : 'Unable to analyze project request.');
      } finally {
        setIsAnalyzing(false);
      }
    },
    [analysisMode, rawRequest, service],
  );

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
    sourceAnalysis,
    brief,
    deliverables,
    questions,
    definitionOfDone,
    runAnalysis,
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
