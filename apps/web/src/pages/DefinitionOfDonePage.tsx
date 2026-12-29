import type {
  DeliverableReviewState,
  DoDReviewState,
  ProjectDeliveryReport,
  QuestionReviewState,
  StructuredProjectBrief,
} from '@briefready/shared-types';
import { ClipboardCheck, Plus } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { ProjectDeliveryPanel } from '@/components/analysis/ProjectDeliveryPanel';
import { CopyButton } from '@/components/common/CopyButton';
import { DemoBanner } from '@/components/common/DemoBanner';
import { EmptyState } from '@/components/common/EmptyState';
import { DodItemRow } from '@/components/dod/DodItemRow';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useClipboard } from '@/hooks/useClipboard';
import type { LiveContextState } from '@/hooks/useWorkspace';
import { formatDefinitionOfDone } from '@/lib/formatters';
import type {
  ArtifactLabel,
  DefinitionOfDoneItem,
  ProjectAnalysis,
  WorkspaceSection,
} from '@/types/domain';

export interface DefinitionOfDonePageProps {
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
  items: DefinitionOfDoneItem[];
  onToggle: (id: string) => void;
  onUpdate: (
    id: string,
    patch: Pick<DefinitionOfDoneItem, 'description' | 'verificationMethod' | 'label'>,
  ) => void;
  onAdd: (
    input: Pick<
      DefinitionOfDoneItem,
      'description' | 'verificationMethod' | 'relatedRequirementId' | 'label'
    >,
  ) => void;
  onRemove: (id: string) => void;
  onNavigate: (section: WorkspaceSection) => void;
}

export function DefinitionOfDonePage({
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
  items,
  onToggle,
  onUpdate,
  onAdd,
  onRemove,
  onNavigate,
}: DefinitionOfDonePageProps) {
  const { copy, isCopied, error: copyError } = useClipboard();
  const [description, setDescription] = useState('');
  const [verificationMethod, setVerificationMethod] = useState('');
  const [label, setLabel] = useState<ArtifactLabel>('suggested');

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
          icon={<ClipboardCheck className="h-8 w-8" aria-hidden="true" />}
          title="Generate Project Brief first"
          description="Complete Phases 3–8 before generating the live Definition of Done."
          actionLabel="Go to Project Brief"
          onAction={() => onNavigate('brief')}
        />
      );
    }
    return (
      <ProjectDeliveryPanel
        initialTab="dod"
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
        icon={<ClipboardCheck className="h-8 w-8" aria-hidden="true" />}
        title="No Definition of Done yet"
        description="Analyze a client request first to review and edit project acceptance criteria."
        actionLabel="Go to Analyze Request"
        onAction={() => onNavigate('analyze')}
      />
    );
  }

  function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!description.trim()) return;
    onAdd({
      description: description.trim(),
      verificationMethod: verificationMethod.trim() || 'Manual review before client sign-off',
      relatedRequirementId: null,
      label,
    });
    setDescription('');
    setVerificationMethod('');
    setLabel('suggested');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Definition of Done
          </h1>
          <p className="text-sm text-muted-foreground">
            Acceptance criteria for <strong>{analysis.projectContext.title}</strong>. Suggested
            criteria must be approved by the client before treating them as final.
          </p>
        </div>

        <CopyButton
          label="Copy Criteria"
          copiedLabel="Criteria Copied"
          variant="default"
          copied={isCopied('dod')}
          onCopy={() => void copy(formatDefinitionOfDone(items), 'dod')}
        />
      </div>

      {copyError ? (
        <p role="alert" className="text-xs font-medium text-missing">
          {copyError}
        </p>
      ) : null}

      <DemoBanner />

      {items.length === 0 ? (
        <EmptyState
          title="No acceptance criteria defined"
          description="Add a criterion below to define how project completion will be verified."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <DodItemRow
              key={item.id}
              item={item}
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
          <CardTitle className="text-sm font-semibold">Add Acceptance Criterion</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="new-dod-desc"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Criterion description
              </label>
              <Textarea
                id="new-dod-desc"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={2}
                placeholder="e.g., Responsive checks completed across mobile and desktop browsers."
                className="min-h-[68px]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="new-dod-verify"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Verification method
                </label>
                <Input
                  id="new-dod-verify"
                  value={verificationMethod}
                  onChange={(event) => setVerificationMethod(event.target.value)}
                  placeholder="e.g., QA checklist & client walkthrough"
                />
              </div>
              <div>
                <label
                  htmlFor="new-dod-label"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Status label
                </label>
                <select
                  id="new-dod-label"
                  value={label}
                  onChange={(event) => setLabel(event.target.value as ArtifactLabel)}
                  className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="suggested">Suggested criterion</option>
                  <option value="to_be_confirmed">To be confirmed</option>
                  <option value="confirmed">Confirmed by request</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={!description.trim()}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Criterion</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
