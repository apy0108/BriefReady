import type {
  DeliverableReviewState,
  DoDReviewState,
  ProjectDeliveryReport,
  QuestionReviewState,
  StructuredProjectBrief,
} from '@briefready/shared-types';
import { ListChecks, Plus } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { ProjectDeliveryPanel } from '@/components/analysis/ProjectDeliveryPanel';
import { CopyButton } from '@/components/common/CopyButton';
import { DemoBanner } from '@/components/common/DemoBanner';
import { EmptyState } from '@/components/common/EmptyState';
import { DeliverableItemRow } from '@/components/deliverables/DeliverableItemRow';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useClipboard } from '@/hooks/useClipboard';
import type { LiveContextState } from '@/hooks/useWorkspace';
import { formatDeliverablesChecklist } from '@/lib/formatters';
import type { Deliverable, PriorityLevel, ProjectAnalysis, WorkspaceSection } from '@/types/domain';

export interface DeliverablesPageProps {
  liveContext?: LiveContextState | null;
  briefReport?: StructuredProjectBrief | null;
  deliveryReport?: ProjectDeliveryReport | null;
  deliveryOrigin?: 'pipeline' | 'manual' | null;
  hasActivePipelineJob?: boolean;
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
  analysis: ProjectAnalysis | null;
  deliverables: Deliverable[];
  onToggle: (id: string) => void;
  onUpdate: (id: string, patch: Pick<Deliverable, 'title' | 'description' | 'priority'>) => void;
  onAdd: (
    input: Pick<Deliverable, 'title' | 'description' | 'priority' | 'relatedRequirementId'>,
  ) => void;
  onRemove: (id: string) => void;
  onNavigate: (section: WorkspaceSection) => void;
}

export function DeliverablesPage({
  liveContext,
  briefReport,
  deliveryReport = null,
  deliveryOrigin = null,
  hasActivePipelineJob = false,
  isGeneratingDelivery = false,
  deliveryError = null,
  deliverableReviews = {},
  questionReviews = {},
  dodReviews = {},
  onRunDelivery,
  onUpdateDeliverableReview,
  onUpdateQuestionReview,
  onUpdateDoDReview,
  analysis,
  deliverables,
  onToggle,
  onUpdate,
  onAdd,
  onRemove,
  onNavigate,
}: DeliverablesPageProps) {
  const { copy, isCopied, error: copyError } = useClipboard();
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newPriority, setNewPriority] = useState<PriorityLevel>('MEDIUM');

  const requirementTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const req of analysis?.requirements ?? []) {
      map.set(req.id, req.title);
    }
    return map;
  }, [analysis?.requirements]);

  if (liveContext) {
    if (!briefReport) {
      return (
        <EmptyState
          icon={<ListChecks className="h-8 w-8" aria-hidden="true" />}
          title="Generate Project Brief first"
          description="Complete Phases 3–8 before generating the live deliverables specification."
          actionLabel="Go to Project Brief"
          onAction={() => onNavigate('brief')}
        />
      );
    }
    return (
      <ProjectDeliveryPanel
        initialTab="deliverables"
        report={deliveryReport}
        resultOrigin={deliveryOrigin}
        hasActivePipelineJob={hasActivePipelineJob}
        isGenerating={isGeneratingDelivery}
        error={deliveryError}
        deliverableReviews={deliverableReviews}
        questionReviews={questionReviews}
        dodReviews={dodReviews}
        onGenerate={() => onRunDelivery?.()}
        onUpdateDeliverableReview={(id, patch) => onUpdateDeliverableReview?.(id, patch)}
        onUpdateQuestionReview={(id, patch) => onUpdateQuestionReview?.(id, patch)}
        onUpdateDoDReview={(id, patch) => onUpdateDoDReview?.(id, patch)}
      />
    );
  }

  if (!analysis) {
    return (
      <EmptyState
        icon={<ListChecks className="h-8 w-8" aria-hidden="true" />}
        title="No deliverables yet"
        description="Analyze a client request first to generate an interactive deliverables checklist."
        actionLabel="Go to Analyze Request"
        onAction={() => onNavigate('analyze')}
      />
    );
  }

  const completedCount = deliverables.filter((d) => d.status === 'complete').length;
  const totalCount = deliverables.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newTitle.trim()) return;
    onAdd({
      title: newTitle.trim(),
      description: newDescription.trim() || 'Manually added deliverable.',
      priority: newPriority,
      relatedRequirementId: null,
    });
    setNewTitle('');
    setNewDescription('');
    setNewPriority('MEDIUM');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Deliverables Checklist
          </h1>
          <p className="text-sm text-muted-foreground">
            Track confirmed vs. suggested deliverables for{' '}
            <strong>{analysis.projectContext.title}</strong>.
          </p>
        </div>

        <CopyButton
          label="Copy Checklist"
          copiedLabel="Checklist Copied"
          variant="default"
          copied={isCopied('deliverables')}
          onCopy={() => void copy(formatDeliverablesChecklist(deliverables), 'deliverables')}
        />
      </div>

      {copyError ? (
        <p role="alert" className="text-xs font-medium text-missing">
          {copyError}
        </p>
      ) : null}

      <DemoBanner />

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">Completion Progress</span>
            <span className="tabular-nums text-muted-foreground">
              {completedCount} of {totalCount} complete ({progressPercent}%)
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-sm bg-surface-subtle">
            <div
              className="h-full bg-primary transition-[width] duration-200"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {deliverables.length === 0 ? (
        <EmptyState
          title="No deliverables listed"
          description="Add a manual deliverable below to start tracking project outputs."
        />
      ) : (
        <div className="space-y-2.5">
          {deliverables.map((item) => (
            <DeliverableItemRow
              key={item.id}
              deliverable={item}
              relatedTitle={
                item.relatedRequirementId
                  ? (requirementTitleMap.get(item.relatedRequirementId) ??
                    item.relatedRequirementId)
                  : null
              }
              onToggle={() => onToggle(item.id)}
              onUpdate={(patch) => onUpdate(item.id, patch)}
              onRemove={() => onRemove(item.id)}
            />
          ))}
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Add Manual Deliverable</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="new-deliverable-title"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Deliverable title
                </label>
                <Input
                  id="new-deliverable-title"
                  value={newTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                  placeholder="e.g., Launch handoff documentation"
                />
              </div>
              <div>
                <label
                  htmlFor="new-deliverable-priority"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Priority
                </label>
                <select
                  id="new-deliverable-priority"
                  value={newPriority}
                  onChange={(event) => setNewPriority(event.target.value as PriorityLevel)}
                  className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="new-deliverable-desc"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Description
              </label>
              <Textarea
                id="new-deliverable-desc"
                value={newDescription}
                onChange={(event) => setNewDescription(event.target.value)}
                rows={2}
                placeholder="Describe what needs to be handed over..."
                className="min-h-[68px]"
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={!newTitle.trim()}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Deliverable</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
