import type {
  ApprovalStatus,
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
import { ArrowRight, CheckCircle2, FileSearch, Info, Loader2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { EvidenceVerificationPanel } from '@/components/analysis/EvidenceVerificationPanel';
import { KeyInsightsPanel } from '@/components/analysis/KeyInsightsPanel';
import { OriginalRequestViewer } from '@/components/analysis/OriginalRequestViewer';
import { PipelineProgressPanel } from '@/components/analysis/PipelineProgressPanel';
import { ProjectContextPanel } from '@/components/analysis/ProjectContextPanel';
import { ProjectDeliveryPanel } from '@/components/analysis/ProjectDeliveryPanel';
import { ProjectOverviewCard } from '@/components/analysis/ProjectOverviewCard';
import { RequirementDiscoveryPanel } from '@/components/analysis/RequirementDiscoveryPanel';
import { RequirementPrioritisationPanel } from '@/components/analysis/RequirementPrioritisationPanel';
import { RequirementRefinementPanel } from '@/components/analysis/RequirementRefinementPanel';
import {
  type FilterValue,
  RequirementSummaryStrip,
} from '@/components/analysis/RequirementSummaryStrip';
import { DemoBanner } from '@/components/common/DemoBanner';
import { EmptyState } from '@/components/common/EmptyState';
import { RequirementCard } from '@/components/requirements/RequirementCard';
import { RequirementFilters } from '@/components/requirements/RequirementFilters';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { LiveContextState } from '@/hooks/useWorkspace';
import { summarizeRequirements } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { ProjectAnalysis, WorkspaceSection } from '@/types/domain';

type LiveViewTab = 'combined' | 'preliminary' | 'deep';

export interface AnalysisPageProps {
  stageStatus?: TwoStageStatus;
  liveContext: LiveContextState | null;
  liveDiscovery: RequirementDiscoveryData | null;
  isDiscovering: boolean;
  discoveryError: string | null;
  onRunDiscovery: () => void;
  verificationReport?: VerificationAuditReport | null;
  isVerifying?: boolean;
  verificationError?: string | null;
  reviewDecisions?: Record<string, UserReviewDecision>;
  onRunVerification?: () => void;
  onSetReviewDecision?: (issueId: string, decision: UserReviewDecision) => void;
  refinementReport?: RequirementRefinementReport | null;
  isRefining?: boolean;
  refinementError?: string | null;
  refinementApprovals?: Record<string, ApprovalStatus>;
  refinementEdits?: Record<string, string>;
  duplicateDecisions?: Record<string, DuplicateReviewAction>;
  onRunRefinement?: () => void;
  onSetRefinementApproval?: (refId: string, status: ApprovalStatus) => void;
  onSetRefinementEdit?: (refId: string, value: string) => void;
  onSetDuplicateDecision?: (dupId: string, action: DuplicateReviewAction) => void;
  prioritisationReport?: RequirementPrioritisationReport | null;
  isPrioritising?: boolean;
  prioritisationError?: string | null;
  priorityApprovals?: Record<string, PriorityApproval>;
  dependencyApprovals?: Record<string, DependencyApproval>;
  sequenceAccepted?: boolean;
  onRunPrioritisation?: () => void;
  onSetPriorityApproval?: (
    requirementId: string,
    patch: {
      status: PriorityApprovalStatus;
      selectedPriority?: RequirementPriority;
      selectedMoSCoW?: MoSCoWCategory;
      rationale?: string;
    },
  ) => void;
  onSetDependencyApproval?: (
    dependencyId: string,
    status: DependencyApprovalStatus,
    rationale?: string,
  ) => void;
  onSetSequenceAccepted?: (accepted: boolean) => void;
  briefReport?: StructuredProjectBrief | null;
  deliveryReport?: ProjectDeliveryReport | null;
  deliveryOrigin?: 'pipeline' | 'manual' | null;
  isGeneratingDelivery?: boolean;
  deliveryError?: string | null;
  deliverableReviews?: Record<string, DeliverableReviewState>;
  questionReviews?: Record<string, QuestionReviewState>;
  dodReviews?: Record<string, DoDReviewState>;
  onRunDelivery?: () => void;
  onUpdateDeliverableReview?: (
    deliverableId: string,
    patch: Partial<Omit<DeliverableReviewState, 'updatedAt'>>,
  ) => void;
  onUpdateQuestionReview?: (
    questionId: string,
    patch: Partial<Omit<QuestionReviewState, 'updatedAt'>>,
  ) => void;
  onUpdateDoDReview?: (
    dodItemId: string,
    patch: Partial<Omit<DoDReviewState, 'updatedAt'>>,
  ) => void;
  pipelineJob?: PipelineJob | null;
  isRecoveredJob?: boolean;
  isPipelinePolling?: boolean;
  pipelineError?: string | null;
  onResumePipeline?: (fromPhase?: PipelinePhaseId) => void;
  onClearActiveAnalysis?: () => void;
  analysis: ProjectAnalysis | null;
  onNavigate: (section: WorkspaceSection) => void;
}

export function AnalysisPage({
  stageStatus = 'idle',
  liveContext,
  liveDiscovery,
  isDiscovering,
  discoveryError,
  onRunDiscovery,
  verificationReport = null,
  isVerifying = false,
  verificationError = null,
  reviewDecisions = {},
  onRunVerification,
  onSetReviewDecision,
  refinementReport = null,
  isRefining = false,
  refinementError = null,
  refinementApprovals = {},
  refinementEdits = {},
  duplicateDecisions = {},
  onRunRefinement,
  onSetRefinementApproval,
  onSetRefinementEdit,
  onSetDuplicateDecision,
  prioritisationReport = null,
  isPrioritising = false,
  prioritisationError = null,
  priorityApprovals = {},
  dependencyApprovals = {},
  sequenceAccepted = false,
  onRunPrioritisation,
  onSetPriorityApproval,
  onSetDependencyApproval,
  onSetSequenceAccepted,
  briefReport = null,
  deliveryReport = null,
  deliveryOrigin = null,
  isGeneratingDelivery = false,
  deliveryError = null,
  deliverableReviews = {},
  questionReviews = {},
  dodReviews = {},
  onRunDelivery,
  onUpdateDeliverableReview,
  onUpdateQuestionReview,
  onUpdateDoDReview,
  pipelineJob = null,
  isRecoveredJob = false,
  isPipelinePolling = false,
  pipelineError = null,
  onResumePipeline,
  onClearActiveAnalysis,
  analysis,
  onNavigate,
}: AnalysisPageProps) {
  const [filter, setFilter] = useState<FilterValue>('ALL');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [activeRequirementId, setActiveRequirementId] = useState<string | null>(null);
  const [liveTab, setLiveTab] = useState<LiveViewTab>('combined');

  const counts = useMemo(
    () => summarizeRequirements(analysis?.requirements ?? []),
    [analysis?.requirements],
  );

  const requirementTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const req of analysis?.requirements ?? []) {
      map.set(req.id, req.title);
    }
    return map;
  }, [analysis?.requirements]);

  const filteredRequirements = useMemo(() => {
    if (!analysis) return [];
    if (filter === 'ALL') return analysis.requirements;
    return analysis.requirements.filter((req) => req.status === filter);
  }, [analysis, filter]);

  // Two-stage live analysis view (Preliminary Stage 1 + optional manual Deep Stage 2)
  if (liveContext) {
    const statusBanner =
      stageStatus === 'stage2_running'
        ? {
            label: 'Preliminary Analysis Ready — Deep Analysis Running…',
            detail:
              'Your Stage 1 context and notes remain available and editable while Stage 2 completes.',
            tone: 'border-unclear-border bg-unclear-bg text-unclear',
            icon: <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />,
          }
        : stageStatus === 'stage2_complete'
          ? {
              label: 'Complete Analysis (Stage 1 + Stage 2)',
              detail: `Preliminary: ${liveContext.data.meta.model} · Deep: ${liveDiscovery?.meta.model ?? 'configured deep model'}`,
              tone: 'border-confirmed-border bg-confirmed-bg text-confirmed',
              icon: <CheckCircle2 className="h-4 w-4" aria-hidden="true" />,
            }
          : stageStatus === 'stage2_failed'
            ? {
                label: 'Preliminary Only — Deep Analysis Unavailable',
                detail: 'Stage 1 findings are preserved. Retry deep analysis when ready.',
                tone: 'border-missing-border bg-missing-bg text-missing',
                icon: <Info className="h-4 w-4" aria-hidden="true" />,
              }
            : {
                label: `Preliminary Analysis (Stage 1 · ${liveContext.data.meta.model})`,
                detail:
                  'Run Deep Analysis manually when you want contradiction, risk, and deeper requirement discovery.',
                tone: 'border-border bg-surface-subtle text-foreground',
                icon: <Info className="h-4 w-4 text-primary" aria-hidden="true" />,
              };

    return (
      <div className="space-y-6">
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3 text-xs',
            statusBanner.tone,
          )}
          role="status"
        >
          <div className="flex items-start gap-2">
            <span className="mt-0.5 shrink-0">{statusBanner.icon}</span>
            <div>
              <p className="font-semibold">{statusBanner.label}</p>
              <p className="mt-0.5 text-muted-foreground">{statusBanner.detail}</p>
            </div>
          </div>

          <div
            className="inline-flex rounded-md border border-border bg-card p-0.5"
            role="tablist"
            aria-label="Analysis stage view"
          >
            {(
              [
                { id: 'combined', label: 'Combined' },
                { id: 'preliminary', label: 'Preliminary (Stage 1)' },
                { id: 'deep', label: 'Deep (Stage 2)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={liveTab === tab.id}
                onClick={() => setLiveTab(tab.id)}
                className={cn(
                  'rounded-sm px-2.5 py-1 text-[11px] font-medium transition-colors',
                  liveTab === tab.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {pipelineJob && onResumePipeline ? (
          <PipelineProgressPanel
            job={pipelineJob}
            isPolling={isPipelinePolling}
            isRecovered={isRecoveredJob}
            error={pipelineError}
            onResume={onResumePipeline}
            onStartNew={onClearActiveAnalysis}
          />
        ) : null}

        {liveTab === 'combined' || liveTab === 'preliminary' ? (
          <ProjectContextPanel
            originalRequest={liveContext.originalRequest}
            projectContext={liveContext.data.projectContext}
            meta={liveContext.data.meta}
          />
        ) : null}

        {liveTab === 'combined' || liveTab === 'deep' ? (
          <>
            <RequirementDiscoveryPanel
              discovery={liveDiscovery}
              isDiscovering={isDiscovering}
              discoveryError={discoveryError}
              onRunDiscovery={onRunDiscovery}
            />
            {liveDiscovery && onRunVerification && onSetReviewDecision ? (
              <EvidenceVerificationPanel
                originalRequest={liveContext.originalRequest}
                report={verificationReport}
                isVerifying={isVerifying}
                verificationError={verificationError}
                reviewDecisions={reviewDecisions}
                onRunVerification={onRunVerification}
                onSetReviewDecision={onSetReviewDecision}
              />
            ) : null}
            {verificationReport &&
            onRunRefinement &&
            onSetRefinementApproval &&
            onSetRefinementEdit &&
            onSetDuplicateDecision ? (
              <RequirementRefinementPanel
                report={refinementReport}
                isRefining={isRefining}
                refinementError={refinementError}
                approvals={refinementApprovals}
                userEdits={refinementEdits}
                duplicateDecisions={duplicateDecisions}
                onRunRefinement={onRunRefinement}
                onSetApproval={onSetRefinementApproval}
                onSetEdit={onSetRefinementEdit}
                onSetDuplicateDecision={onSetDuplicateDecision}
              />
            ) : null}
            {refinementReport &&
            onRunPrioritisation &&
            onSetPriorityApproval &&
            onSetDependencyApproval &&
            onSetSequenceAccepted ? (
              <RequirementPrioritisationPanel
                report={prioritisationReport}
                isPrioritising={isPrioritising}
                prioritisationError={prioritisationError}
                priorityApprovals={priorityApprovals}
                dependencyApprovals={dependencyApprovals}
                sequenceAccepted={sequenceAccepted}
                onRunPrioritisation={onRunPrioritisation}
                onSetPriorityApproval={onSetPriorityApproval}
                onSetDependencyApproval={onSetDependencyApproval}
                onSetSequenceAccepted={onSetSequenceAccepted}
              />
            ) : null}
            {prioritisationReport && !briefReport ? (
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="space-y-0.5 text-sm">
                    <p className="font-semibold text-foreground">
                      Ready for Phase 8 — Structured Project Brief
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Generate the project brief to consolidate Phases 3–7 and unlock Phase 9
                      Deliverables, Client Questions, and Definition of Done.
                    </p>
                  </div>
                  <Button type="button" onClick={() => onNavigate('brief')}>
                    <span>Open Project Brief</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </CardContent>
              </Card>
            ) : null}
            {briefReport &&
            onRunDelivery &&
            onUpdateDeliverableReview &&
            onUpdateQuestionReview &&
            onUpdateDoDReview ? (
              <ProjectDeliveryPanel
                report={deliveryReport}
                resultOrigin={deliveryOrigin}
                hasActivePipelineJob={pipelineJob !== null}
                isGenerating={isGeneratingDelivery}
                error={deliveryError}
                deliverableReviews={deliverableReviews}
                questionReviews={questionReviews}
                dodReviews={dodReviews}
                onGenerate={onRunDelivery}
                onUpdateDeliverableReview={onUpdateDeliverableReview}
                onUpdateQuestionReview={onUpdateQuestionReview}
                onUpdateDoDReview={onUpdateDoDReview}
              />
            ) : null}
          </>
        ) : null}
      </div>
    );
  }

  if (!analysis) {
    if (pipelineJob && onResumePipeline) {
      return (
        <div className="space-y-6">
          <PipelineProgressPanel
            job={pipelineJob}
            isPolling={isPipelinePolling}
            isRecovered={isRecoveredJob}
            error={pipelineError}
            onResume={onResumePipeline}
            onStartNew={onClearActiveAnalysis}
          />
          <EmptyState
            icon={<FileSearch className="h-8 w-8" aria-hidden="true" />}
            title="Waiting for Project Understanding"
            description="Phase 3 output is not yet available for this pipeline job. Resume the failed phase or start a new analysis."
            actionLabel="Go to Analyze Request"
            onAction={() => onNavigate('analyze')}
          />
        </div>
      );
    }
    return (
      <EmptyState
        icon={<FileSearch className="h-8 w-8" aria-hidden="true" />}
        title="No analysis yet"
        description="Submit a client project request first to generate live project context via Gemini."
        actionLabel="Go to Analyze Request"
        onAction={() => onNavigate('analyze')}
      />
    );
  }

  function handleToggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    setActiveRequirementId(id);
  }

  function handleSelectFromHighlight(id: string) {
    setFilter('ALL');
    setActiveRequirementId(id);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <DemoBanner />

      <ProjectOverviewCard context={analysis.projectContext} analysisMode={analysis.analysisMode} />

      <RequirementSummaryStrip
        total={counts.total}
        confirmed={counts.confirmed}
        unclear={counts.unclear}
        missing={counts.missing}
        activeFilter={filter}
        onSelectFilter={setFilter}
      />

      <KeyInsightsPanel insights={analysis.insights} />

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <section className="lg:col-span-5" aria-label="Original client request">
          <OriginalRequestViewer
            originalRequest={analysis.originalRequest}
            requirements={analysis.requirements}
            activeRequirementId={activeRequirementId}
            onSelectRequirement={handleSelectFromHighlight}
          />
        </section>

        <section className="space-y-4 lg:col-span-7" aria-label="Requirement analysis">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-foreground">Requirement Analysis</h2>
            <RequirementFilters activeFilter={filter} counts={counts} onChange={setFilter} />
          </div>

          {filteredRequirements.length === 0 ? (
            <EmptyState
              title={`No ${filter.toLowerCase()} requirements`}
              description="Try switching to another filter to review the rest of the project requirements."
              actionLabel="Show all requirements"
              onAction={() => setFilter('ALL')}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredRequirements.map((req) => (
                <RequirementCard
                  key={req.id}
                  requirement={req}
                  expanded={expandedIds.has(req.id)}
                  highlighted={activeRequirementId === req.id}
                  requirementTitleMap={requirementTitleMap}
                  onToggleExpand={() => handleToggleExpand(req.id)}
                  onFocusEvidence={() => setActiveRequirementId(req.id)}
                />
              ))}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => onNavigate('questions')}>
              Review Client Questions
            </Button>
            <Button type="button" onClick={() => onNavigate('brief')}>
              <span>Open Project Brief</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
