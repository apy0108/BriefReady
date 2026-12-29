import type {
  DeliverableReviewState,
  DoDReviewState,
  ProjectDeliveryReport,
  QuestionReviewState,
  StructuredProjectBrief,
} from '@briefready/shared-types';
import { MessageSquare, Plus } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';
import { ProjectDeliveryPanel } from '@/components/analysis/ProjectDeliveryPanel';
import { CopyButton } from '@/components/common/CopyButton';
import { DemoBanner } from '@/components/common/DemoBanner';
import { EmptyState } from '@/components/common/EmptyState';
import { QuestionCard } from '@/components/questions/QuestionCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useClipboard } from '@/hooks/useClipboard';
import type { LiveContextState } from '@/hooks/useWorkspace';
import { formatClientQuestions } from '@/lib/formatters';
import type {
  ClientQuestion,
  PriorityLevel,
  ProjectAnalysis,
  WorkspaceSection,
} from '@/types/domain';

const PRIORITY_GROUPS: Array<{ key: PriorityLevel; label: string; description: string }> = [
  { key: 'HIGH', label: 'High Priority', description: 'Resolve before starting development.' },
  { key: 'MEDIUM', label: 'Medium Priority', description: 'Clarify during early design/scoping.' },
  { key: 'LOW', label: 'Low Priority', description: 'Helpful details to confirm before launch.' },
];

export interface QuestionsPageProps {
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
  questions: ClientQuestion[];
  onUpdate: (id: string, patch: Pick<ClientQuestion, 'question' | 'reason' | 'priority'>) => void;
  onAdd: (
    input: Pick<ClientQuestion, 'question' | 'reason' | 'priority' | 'relatedRequirementId'>,
  ) => void;
  onRemove: (id: string) => void;
  onNavigate: (section: WorkspaceSection) => void;
}

export function QuestionsPage({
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
  questions,
  onUpdate,
  onAdd,
  onRemove,
  onNavigate,
}: QuestionsPageProps) {
  const { copy, isCopied, error: copyError } = useClipboard();
  const [newQuestion, setNewQuestion] = useState('');
  const [newReason, setNewReason] = useState('');
  const [newPriority, setNewPriority] = useState<PriorityLevel>('HIGH');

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
          icon={<MessageSquare className="h-8 w-8" aria-hidden="true" />}
          title="Generate Project Brief first"
          description="Complete Phases 3–8 before generating live client clarification questions."
          actionLabel="Go to Project Brief"
          onAction={() => onNavigate('brief')}
        />
      );
    }
    return (
      <ProjectDeliveryPanel
        initialTab="questions"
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
        icon={<MessageSquare className="h-8 w-8" aria-hidden="true" />}
        title="No client questions yet"
        description="Analyze a client request first to generate prioritized clarification questions."
        actionLabel="Go to Analyze Request"
        onAction={() => onNavigate('analyze')}
      />
    );
  }

  function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newQuestion.trim()) return;
    onAdd({
      question: newQuestion.trim(),
      reason: newReason.trim() || 'Added manually to clarify project expectations.',
      priority: newPriority,
      relatedRequirementId: null,
    });
    setNewQuestion('');
    setNewReason('');
    setNewPriority('HIGH');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Client Clarification Questions
          </h1>
          <p className="text-sm text-muted-foreground">
            Copy-ready questions grouped by priority for{' '}
            <strong>{analysis.projectContext.title}</strong>.
          </p>
        </div>

        <CopyButton
          label="Copy All Questions"
          copiedLabel="Questions Copied"
          variant="default"
          copied={isCopied('all-questions')}
          onCopy={() => void copy(formatClientQuestions(questions), 'all-questions')}
        />
      </div>

      {copyError ? (
        <p role="alert" className="text-xs font-medium text-missing">
          {copyError}
        </p>
      ) : null}

      <DemoBanner />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Add Clarification Question</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="new-question-text"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Question
              </label>
              <Textarea
                id="new-question-text"
                value={newQuestion}
                onChange={(event) => setNewQuestion(event.target.value)}
                rows={2}
                placeholder="Write a clear, client-ready question..."
                className="min-h-[68px]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="new-question-reason"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Reason for asking
                </label>
                <Textarea
                  id="new-question-reason"
                  value={newReason}
                  onChange={(event) => setNewReason(event.target.value)}
                  rows={2}
                  placeholder="Why does this decision matter for scope or timeline?"
                  className="min-h-[60px]"
                />
              </div>
              <div>
                <label
                  htmlFor="new-question-priority"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Priority
                </label>
                <select
                  id="new-question-priority"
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

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={!newQuestion.trim()}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Question</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {questions.length === 0 ? (
        <EmptyState
          title="No clarification questions"
          description="Use the form above to add questions you want to send to the client."
        />
      ) : (
        <div className="space-y-6">
          {PRIORITY_GROUPS.map((group) => {
            const items = questions.filter((q) => q.priority === group.key);
            if (items.length === 0) return null;

            return (
              <section key={group.key} className="space-y-2.5" aria-label={group.label}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold text-foreground">
                    {group.label}{' '}
                    <span className="font-normal text-muted-foreground">({items.length})</span>
                  </h2>
                  <p className="text-xs text-muted-foreground">{group.description}</p>
                </div>

                <div className="space-y-2.5">
                  {items.map((question) => (
                    <QuestionCard
                      key={question.id}
                      question={question}
                      relatedTitle={
                        question.relatedRequirementId
                          ? (requirementTitleMap.get(question.relatedRequirementId) ??
                            question.relatedRequirementId)
                          : null
                      }
                      copied={isCopied(`q-${question.id}`)}
                      onCopy={() =>
                        void copy(
                          `${question.question}\nWhy we're asking: ${question.reason}`,
                          `q-${question.id}`,
                        )
                      }
                      onUpdate={(patch) => onUpdate(question.id, patch)}
                      onRemove={() => onRemove(question.id)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
