import type {
  ApprovalStatus,
  DeliverableApprovalStatus,
  DeliverableDeliveryStatus,
  DeliverableReviewState,
  DoDCompletionStatus,
  DoDLevel,
  DoDReviewState,
  ProjectDeliveryReport,
  QuestionPriority,
  QuestionResponseStatus,
  QuestionReviewState,
} from '@briefready/shared-types';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitBranch,
  HelpCircle,
  Loader2,
  Package,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type DeliveryTab = 'deliverables' | 'questions' | 'dod' | 'traceability';

const PRIORITY_ORDER: Record<QuestionPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const CLASSIFICATION_STYLES: Record<string, string> = {
  established: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  proposed: 'border-sky-200 bg-sky-50 text-sky-800',
  unresolved: 'border-amber-200 bg-amber-50 text-amber-800',
  out_of_scope: 'border-border bg-muted text-muted-foreground',
};

const PRIORITY_STYLES: Record<string, string> = {
  critical: 'border-red-200 bg-red-50 text-red-800',
  high: 'border-amber-200 bg-amber-50 text-amber-800',
  medium: 'border-border bg-muted text-foreground',
  low: 'border-border bg-background text-muted-foreground',
  deferred: 'border-border bg-background text-muted-foreground',
};

function labelize(value: string): string {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export interface ProjectDeliveryPanelProps {
  initialTab?: DeliveryTab;
  report: ProjectDeliveryReport | null;
  resultOrigin?: 'pipeline' | 'manual' | null;
  hasActivePipelineJob?: boolean;
  isGenerating: boolean;
  error: string | null;
  deliverableReviews: Record<string, DeliverableReviewState>;
  questionReviews: Record<string, QuestionReviewState>;
  dodReviews: Record<string, DoDReviewState>;
  onGenerate: () => void;
  onUpdateDeliverableReview: (
    deliverableId: string,
    patch: Partial<Omit<DeliverableReviewState, 'updatedAt'>>,
  ) => void;
  onUpdateQuestionReview: (
    questionId: string,
    patch: Partial<Omit<QuestionReviewState, 'updatedAt'>>,
  ) => void;
  onUpdateDoDReview: (
    dodItemId: string,
    patch: Partial<Omit<DoDReviewState, 'updatedAt'>>,
  ) => void;
}

export function ProjectDeliveryPanel({
  initialTab = 'deliverables',
  report,
  resultOrigin = null,
  hasActivePipelineJob = false,
  isGenerating,
  error,
  deliverableReviews,
  questionReviews,
  dodReviews,
  onGenerate,
  onUpdateDeliverableReview,
  onUpdateQuestionReview,
  onUpdateDoDReview,
}: ProjectDeliveryPanelProps) {
  const [activeTab, setActiveTab] = useState<DeliveryTab>(initialTab);
  const [expandedDeliverables, setExpandedDeliverables] = useState<Set<string>>(() => new Set());
  const [editingDeliverableId, setEditingDeliverableId] = useState<string | null>(null);
  const [delDraftTitle, setDelDraftTitle] = useState('');
  const [delDraftDesc, setDelDraftDesc] = useState('');
  const [oosPromptId, setOosPromptId] = useState<string | null>(null);
  const [oosRationale, setOosRationale] = useState('');

  // Question filters & editing
  const [qSearch, setQSearch] = useState('');
  const [qCategory, setQCategory] = useState('ALL');
  const [qStatus, setQStatus] = useState('ALL');
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qDraftTitle, setQDraftTitle] = useState('');
  const [qDraftText, setQDraftText] = useState('');
  const [qAnswerDrafts, setQAnswerDrafts] = useState<Record<string, string>>({});
  const [qNoteDrafts, setQNoteDrafts] = useState<Record<string, string>>({});

  // DoD filters, editing, waiver rationale & dependency guard
  const [dodLevelFilter, setDodLevelFilter] = useState<'ALL' | DoDLevel>('ALL');
  const [waiverPromptId, setWaiverPromptId] = useState<string | null>(null);
  const [waiverRationaleDraft, setWaiverRationaleDraft] = useState('');
  const [dodGuardMessage, setDodGuardMessage] = useState<string | null>(null);

  const categories = useMemo(() => {
    if (!report) return [];
    return Array.from(new Set(report.questions.map((q) => q.category)));
  }, [report]);

  const filteredQuestions = useMemo(() => {
    if (!report) return [];
    const needle = qSearch.trim().toLowerCase();
    return [...report.questions]
      .filter((q) => {
        const review = questionReviews[q.questionId];
        const status = review?.responseStatus ?? q.responseStatus;
        if (qCategory !== 'ALL' && q.category !== qCategory) return false;
        if (qStatus !== 'ALL' && status !== qStatus) return false;
        if (!needle) return true;
        const text = `${q.questionId} ${review?.editedTitle ?? q.questionTitle} ${review?.editedText ?? q.questionText} ${q.category}`.toLowerCase();
        return text.includes(needle);
      })
      .sort((a, b) => PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority]);
  }, [qCategory, qSearch, qStatus, questionReviews, report]);

  const groupedQuestions = useMemo(() => {
    const groups = new Map<string, typeof filteredQuestions>();
    for (const q of filteredQuestions) {
      const list = groups.get(q.category) ?? [];
      list.push(q);
      groups.set(q.category, list);
    }
    return Array.from(groups.entries());
  }, [filteredQuestions]);

  const dodStats = useMemo(() => {
    if (!report) {
      return { total: 0, completed: 0, blocked: 0, waived: 0, needsReview: 0, pct: 0 };
    }
    let completed = 0;
    let blocked = 0;
    let waived = 0;
    let needsReview = 0;
    for (const item of report.definitionOfDone) {
      const status = dodReviews[item.dodItemId]?.status ?? item.status;
      if (status === 'completed') completed += 1;
      else if (status === 'blocked') blocked += 1;
      else if (status === 'waived') waived += 1;
      else if (status === 'needs_review') needsReview += 1;
    }
    const denominator = Math.max(1, report.definitionOfDone.length - waived);
    const pct =
      report.definitionOfDone.length === 0 ? 0 : Math.round((completed / denominator) * 100);
    return {
      total: report.definitionOfDone.length,
      completed,
      blocked,
      waived,
      needsReview,
      pct,
    };
  }, [dodReviews, report]);

  const questionCounts = useMemo(() => {
    if (!report) return { unanswered: 0, answered: 0, followUp: 0 };
    let unanswered = 0;
    let answered = 0;
    let followUp = 0;
    for (const q of report.questions) {
      const status = questionReviews[q.questionId]?.responseStatus ?? q.responseStatus;
      if (status === 'answered') answered += 1;
      else if (status === 'needs_follow_up') followUp += 1;
      else if (status === 'unanswered') unanswered += 1;
    }
    return { unanswered, answered, followUp };
  }, [questionReviews, report]);

  function toggleDeliverable(id: string) {
    setExpandedDeliverables((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleDoDStatusChange(dodItemId: string, nextStatus: DoDCompletionStatus) {
    if (!report) return;
    setDodGuardMessage(null);
    const item = report.definitionOfDone.find((d) => d.dodItemId === dodItemId);
    if (!item) return;

    if (nextStatus === 'waived') {
      setWaiverPromptId(dodItemId);
      setWaiverRationaleDraft(dodReviews[dodItemId]?.waiverRationale ?? '');
      return;
    }

    if (nextStatus === 'completed' && item.prerequisiteDeliverableIds.length > 0) {
      const incompletePrereqs = item.prerequisiteDeliverableIds.filter((delId) => {
        const del = report.deliverables.find((d) => d.deliverableId === delId);
        const delStatus = deliverableReviews[delId]?.deliveryStatus ?? del?.deliveryStatus;
        return delStatus !== 'completed';
      });
      if (incompletePrereqs.length > 0) {
        setDodGuardMessage(
          `Cannot mark ${dodItemId} completed while prerequisite deliverable(s) remain incomplete: ${incompletePrereqs.join(', ')}.`,
        );
        return;
      }
    }

    onUpdateDoDReview(dodItemId, { status: nextStatus });
  }

  const visibleDoDItems = useMemo(() => {
    if (!report) return [];
    if (dodLevelFilter === 'ALL') return report.definitionOfDone;
    return report.definitionOfDone.filter((item) => item.level === dodLevelFilter);
  }, [dodLevelFilter, report]);

  return (
    <section
      aria-label="Deliverables, Client Questions & Definition of Done"
      className="space-y-4"
    >
      <Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-3 sm:flex-row">
          <div className="space-y-1">
            <CardTitle className="text-base">
              Phase 9 — Deliverables, Client Questions & Definition of Done
            </CardTitle>
            <CardDescription>
              Consolidates Phases 3–8 into reviewable deliverables, prioritised client questions,
              and a three-level Definition of Done. Never auto-approves or auto-completes items.
            </CardDescription>
          </div>
          <Button type="button" disabled={isGenerating} onClick={onGenerate}>
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Generating Delivery Plan...</span>
              </>
            ) : (
              <span>{report ? 'Regenerate Delivery Plan' : 'Generate Delivery Plan'}</span>
            )}
          </Button>
        </CardHeader>

        {error ? (
          <CardContent className="pt-0">
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
            >
              {error}
            </div>
          </CardContent>
        ) : null}

        {report?.isStale ? (
          <CardContent className="pt-0">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Delivery plan is stale (affected:{' '}
                  {report.affectedGroups.join(', ') || 'all groups'})
                </p>
                <ul className="list-disc pl-4">
                  {report.staleReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            </div>
          </CardContent>
        ) : null}

        {report ? (
          <CardContent className="space-y-4">
            {resultOrigin === 'manual' ? (
              <div
                role="note"
                className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                <strong>Generated manually in this session</strong> — not persisted to{' '}
                {hasActivePipelineJob
                  ? 'the active pipeline job. Phase 9 progress reflects pipeline execution only.'
                  : 'a pipeline job.'}
              </div>
            ) : resultOrigin === 'pipeline' ? (
              <div
                role="note"
                className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
              >
                <strong>Persisted in pipeline job</strong> — generated and saved during pipeline
                Phase 9 execution.
              </div>
            ) : null}
            {report.warnings.length > 0 ? (
              <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground space-y-0.5">
                <p className="font-semibold text-foreground">Integrity Notes</p>
                <ul className="list-disc pl-4">
                  {report.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div
              className="inline-flex flex-wrap gap-1 rounded-md border border-border bg-muted/40 p-1"
              role="tablist"
              aria-label="Project delivery sections"
            >
              {(
                [
                  {
                    id: 'deliverables',
                    label: `Deliverables (${report.summary.totalDeliverables})`,
                    icon: Package,
                  },
                  {
                    id: 'questions',
                    label: `Client Questions (${report.summary.totalQuestions})`,
                    icon: HelpCircle,
                  },
                  {
                    id: 'dod',
                    label: `Definition of Done (${report.summary.totalDoDItems})`,
                    icon: CheckCircle2,
                  },
                  {
                    id: 'traceability',
                    label: 'Traceability Explorer',
                    icon: GitBranch,
                  },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === id}
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors',
                    activeTab === id
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {activeTab === 'deliverables' ? (
              <div className="space-y-4">
                <div className="grid gap-2 sm:grid-cols-5 text-xs">
                  <div className="rounded-md border border-border p-2.5">
                    <p className="text-muted-foreground">Total</p>
                    <p className="text-base font-semibold">{report.summary.totalDeliverables}</p>
                  </div>
                  <div className="rounded-md border border-emerald-200 bg-emerald-50/40 p-2.5">
                    <p className="text-emerald-800">Established</p>
                    <p className="text-base font-semibold text-emerald-900">
                      {report.summary.establishedDeliverables}
                    </p>
                  </div>
                  <div className="rounded-md border border-sky-200 bg-sky-50/40 p-2.5">
                    <p className="text-sky-800">Proposed</p>
                    <p className="text-base font-semibold text-sky-900">
                      {report.summary.proposedDeliverables}
                    </p>
                  </div>
                  <div className="rounded-md border border-amber-200 bg-amber-50/40 p-2.5">
                    <p className="text-amber-800">Unresolved</p>
                    <p className="text-base font-semibold text-amber-900">
                      {report.summary.unresolvedDeliverables}
                    </p>
                  </div>
                  <div className="rounded-md border border-border bg-muted/40 p-2.5">
                    <p className="text-muted-foreground">Out of Scope</p>
                    <p className="text-base font-semibold">
                      {report.summary.outOfScopeDeliverables}
                    </p>
                  </div>
                </div>

                {report.duplicateDeliverables.length > 0 ? (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                    <p className="font-semibold">Potential duplicate deliverables flagged</p>
                    {report.duplicateDeliverables.map((dup) => (
                      <p key={dup.id}>
                        {dup.deliverableIdA} & {dup.deliverableIdB}: {dup.explanation}
                      </p>
                    ))}
                  </div>
                ) : null}

                <div className="space-y-2.5">
                  {report.deliverables.map((del) => {
                    const review = deliverableReviews[del.deliverableId];
                    const expanded = expandedDeliverables.has(del.deliverableId);
                    const approval: DeliverableApprovalStatus =
                      review?.approvalStatus ?? del.approvalStatus;
                    const deliveryStatus: DeliverableDeliveryStatus =
                      review?.deliveryStatus ?? del.deliveryStatus;
                    const displayTitle = review?.editedTitle ?? del.title;
                    const displayDesc = review?.editedDescription ?? del.description;

                    return (
                      <div
                        key={del.deliverableId}
                        className="rounded-md border border-border bg-background p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => toggleDeliverable(del.deliverableId)}
                            className="flex items-start gap-2 text-left"
                          >
                            {expanded ? (
                              <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                            )}
                            <div>
                              <p className="text-sm font-semibold text-foreground">
                                <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                                  {del.deliverableId}
                                </span>
                                {displayTitle}
                                {del.parentDeliverableId ? (
                                  <span className="ml-2 text-[11px] font-normal text-muted-foreground">
                                    (child of {del.parentDeliverableId})
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {del.category} · Approval: {labelize(approval)} · Delivery:{' '}
                                {labelize(deliveryStatus)}
                              </p>
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span
                              className={cn(
                                'rounded border px-1.5 py-0.5 font-medium',
                                CLASSIFICATION_STYLES[del.classification],
                              )}
                            >
                              {labelize(del.classification)}
                            </span>
                            <span
                              className={cn(
                                'rounded border px-1.5 py-0.5 font-medium',
                                PRIORITY_STYLES[del.priority],
                              )}
                            >
                              {labelize(del.priority)}
                            </span>
                          </div>
                        </div>

                        {expanded ? (
                          <div className="space-y-3 border-t border-border pt-3 text-xs">
                            {editingDeliverableId === del.deliverableId ? (
                              <div className="space-y-2 rounded-md border border-border bg-muted/30 p-2.5">
                                <input
                                  aria-label={`Edit title for ${del.deliverableId}`}
                                  value={delDraftTitle}
                                  onChange={(e) => setDelDraftTitle(e.target.value)}
                                  className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
                                />
                                <Textarea
                                  aria-label={`Edit description for ${del.deliverableId}`}
                                  rows={2}
                                  value={delDraftDesc}
                                  onChange={(e) => setDelDraftDesc(e.target.value)}
                                />
                                <div className="flex gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => {
                                      onUpdateDeliverableReview(del.deliverableId, {
                                        editedTitle: delDraftTitle.trim() || del.title,
                                        editedDescription: delDraftDesc.trim() || del.description,
                                      });
                                      setEditingDeliverableId(null);
                                    }}
                                  >
                                    Save edit
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setEditingDeliverableId(null)}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <p className="text-foreground">{displayDesc}</p>
                            )}

                            <div className="flex flex-wrap gap-3 text-muted-foreground">
                              <span>
                                Requirements:{' '}
                                <strong className="font-mono text-foreground">
                                  {del.relatedRequirementIds.join(', ') || 'None'}
                                </strong>
                              </span>
                              {del.dependencies.length > 0 ? (
                                <span>
                                  Dependencies:{' '}
                                  <strong className="font-mono text-foreground">
                                    {del.dependencies.join(', ')}
                                  </strong>
                                </span>
                              ) : null}
                              <span>Evidence: {del.evidenceStatus}</span>
                            </div>

                            {del.completionConditions.length > 0 ? (
                              <div className="space-y-1">
                                <p className="font-semibold text-foreground">
                                  Completion Conditions
                                </p>
                                <ul className="space-y-1">
                                  {del.completionConditions.map((cond) => (
                                    <li key={cond.id} className="text-muted-foreground">
                                      <span className="mr-1.5 rounded border border-border bg-muted px-1 py-0.5 text-[10px] font-medium text-foreground">
                                        {labelize(cond.status)}
                                      </span>
                                      {cond.statement}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ) : null}

                            {oosPromptId === del.deliverableId ? (
                              <div className="space-y-2 rounded border border-amber-200 bg-amber-50 p-2.5">
                                <label
                                  htmlFor={`${del.deliverableId}-oos-rationale`}
                                  className="font-medium text-amber-900"
                                >
                                  Explicit rationale required to mark out of scope
                                </label>
                                <input
                                  id={`${del.deliverableId}-oos-rationale`}
                                  value={oosRationale}
                                  onChange={(e) => setOosRationale(e.target.value)}
                                  placeholder="Explain why the client excluded this deliverable..."
                                  className="w-full rounded border border-amber-300 bg-background px-2 py-1 text-xs"
                                />
                                <div className="flex gap-2">
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={!oosRationale.trim()}
                                    onClick={() => {
                                      onUpdateDeliverableReview(del.deliverableId, {
                                        approvalStatus: 'out_of_scope',
                                        rationale: oosRationale.trim(),
                                      });
                                      setOosPromptId(null);
                                      setOosRationale('');
                                    }}
                                  >
                                    Confirm out of scope
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setOosPromptId(null)}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                            ) : null}

                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  onUpdateDeliverableReview(del.deliverableId, {
                                    approvalStatus: 'approved',
                                  })
                                }
                              >
                                Approve
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  onUpdateDeliverableReview(del.deliverableId, {
                                    approvalStatus: 'rejected',
                                  })
                                }
                              >
                                Reject
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  onUpdateDeliverableReview(del.deliverableId, {
                                    approvalStatus: 'needs_clarification',
                                  })
                                }
                              >
                                Mark for Clarification
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setOosPromptId(del.deliverableId)}
                              >
                                Mark Out of Scope
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setEditingDeliverableId(del.deliverableId);
                                  setDelDraftTitle(displayTitle);
                                  setDelDraftDesc(displayDesc);
                                }}
                              >
                                Edit
                              </Button>
                              <select
                                aria-label={`Delivery status for ${del.deliverableId}`}
                                value={deliveryStatus}
                                onChange={(e) =>
                                  onUpdateDeliverableReview(del.deliverableId, {
                                    deliveryStatus: e.target.value as DeliverableDeliveryStatus,
                                  })
                                }
                                className="h-8 rounded border border-border bg-background px-2 text-xs"
                              >
                                <option value="not_started">Not Started</option>
                                <option value="in_progress">In Progress</option>
                                <option value="completed">Completed</option>
                                <option value="blocked">Blocked</option>
                              </select>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {activeTab === 'questions' ? (
              <div className="space-y-4">
                <div className="grid gap-2 sm:grid-cols-6 text-xs">
                  <div className="rounded border border-border p-2">
                    <p className="text-muted-foreground">Total</p>
                    <p className="text-base font-semibold">{report.summary.totalQuestions}</p>
                  </div>
                  <div className="rounded border border-red-200 bg-red-50/40 p-2">
                    <p className="text-red-800">Critical</p>
                    <p className="text-base font-semibold text-red-900">
                      {report.summary.criticalQuestions}
                    </p>
                  </div>
                  <div className="rounded border border-amber-200 bg-amber-50/40 p-2">
                    <p className="text-amber-800">High</p>
                    <p className="text-base font-semibold text-amber-900">
                      {report.summary.highQuestions}
                    </p>
                  </div>
                  <div className="rounded border border-border p-2">
                    <p className="text-muted-foreground">Unanswered</p>
                    <p className="text-base font-semibold">{questionCounts.unanswered}</p>
                  </div>
                  <div className="rounded border border-emerald-200 bg-emerald-50/40 p-2">
                    <p className="text-emerald-800">Answered</p>
                    <p className="text-base font-semibold text-emerald-900">
                      {questionCounts.answered}
                    </p>
                  </div>
                  <div className="rounded border border-border p-2">
                    <p className="text-muted-foreground">Blocking</p>
                    <p className="text-base font-semibold">{report.summary.blockingQuestions}</p>
                  </div>
                </div>

                {report.duplicateQuestions.length > 0 ? (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                    <p className="font-semibold">Potential duplicate questions detected</p>
                    {report.duplicateQuestions.map((dup) => (
                      <p key={dup.id}>{dup.explanation}</p>
                    ))}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      aria-label="Search client questions"
                      value={qSearch}
                      onChange={(e) => setQSearch(e.target.value)}
                      placeholder="Search questions..."
                      className="h-9 w-full rounded-md border border-border bg-background pl-8 pr-3 text-xs"
                    />
                  </div>
                  <select
                    aria-label="Filter questions by category"
                    value={qCategory}
                    onChange={(e) => setQCategory(e.target.value)}
                    className="h-9 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    <option value="ALL">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter questions by status"
                    value={qStatus}
                    onChange={(e) => setQStatus(e.target.value)}
                    className="h-9 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="unanswered">Unanswered</option>
                    <option value="answered">Answered</option>
                    <option value="needs_follow_up">Needs Follow-up</option>
                    <option value="rejected">Rejected</option>
                    <option value="deferred">Deferred</option>
                  </select>
                </div>

                {groupedQuestions.map(([category, items]) => (
                  <div key={category} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {category}
                    </h3>
                    {items.map((q) => {
                      const review = questionReviews[q.questionId];
                      const status: QuestionResponseStatus =
                        review?.responseStatus ?? q.responseStatus;
                      const approval: ApprovalStatus = review?.approvalStatus ?? q.approvalStatus;
                      const answerDraft =
                        qAnswerDrafts[q.questionId] ?? review?.clientAnswer ?? '';
                      const noteDraft =
                        qNoteDrafts[q.questionId] ?? review?.supportingNotes ?? '';

                      return (
                        <div
                          key={q.questionId}
                          className={cn(
                            'rounded-md border p-3 text-xs space-y-2',
                            q.blocksImplementation
                              ? 'border-red-200 bg-red-50/20'
                              : 'border-border bg-background',
                          )}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-0.5">
                              <p className="text-sm font-semibold text-foreground">
                                <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                                  {q.questionId}
                                </span>
                                {review?.editedTitle ?? q.questionTitle}
                              </p>
                              {editingQuestionId === q.questionId ? (
                                <div className="space-y-2 pt-1">
                                  <input
                                    aria-label={`Edit title for ${q.questionId}`}
                                    value={qDraftTitle}
                                    onChange={(e) => setQDraftTitle(e.target.value)}
                                    className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
                                  />
                                  <Textarea
                                    aria-label={`Edit text for ${q.questionId}`}
                                    rows={2}
                                    value={qDraftText}
                                    onChange={(e) => setQDraftText(e.target.value)}
                                  />
                                  <div className="flex gap-2">
                                    <Button
                                      type="button"
                                      size="sm"
                                      onClick={() => {
                                        onUpdateQuestionReview(q.questionId, {
                                          editedTitle: qDraftTitle.trim() || q.questionTitle,
                                          editedText: qDraftText.trim() || q.questionText,
                                        });
                                        setEditingQuestionId(null);
                                      }}
                                    >
                                      Save question
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setEditingQuestionId(null)}
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                </div>
                              ) : (
                                <p className="text-foreground">
                                  {review?.editedText ?? q.questionText}
                                </p>
                              )}
                              {review?.editedText ? (
                                <p className="text-[11px] text-muted-foreground">
                                  Original question preserved: {q.questionText}
                                </p>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap gap-1.5 text-[11px]">
                              <span
                                className={cn(
                                  'rounded border px-1.5 py-0.5 font-medium',
                                  PRIORITY_STYLES[q.priority],
                                )}
                              >
                                {labelize(q.priority)}
                              </span>
                              {q.blocksImplementation ? (
                                <span className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 font-medium text-red-800">
                                  Blocks Implementation
                                </span>
                              ) : null}
                              <span className="rounded border border-border bg-muted px-1.5 py-0.5">
                                {labelize(status)}
                              </span>
                            </div>
                          </div>

                          <p className="text-muted-foreground">
                            <strong>Impact if unanswered:</strong> {q.impactIfUnanswered}
                          </p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Reqs: {q.relatedRequirementIds.join(', ') || 'None'} · Deliverables:{' '}
                            {q.relatedDeliverableIds.join(', ') || 'None'} · Issues:{' '}
                            {q.originatingIssueIds.join(', ') || 'None'}
                          </p>

                          <div className="grid gap-2 sm:grid-cols-2 pt-1">
                            <Textarea
                              aria-label={`Client answer for ${q.questionId}`}
                              rows={2}
                              value={answerDraft}
                              onChange={(e) =>
                                setQAnswerDrafts((prev) => ({
                                  ...prev,
                                  [q.questionId]: e.target.value,
                                }))
                              }
                              placeholder="Record client response (not auto-confirmed as a requirement)..."
                            />
                            <Textarea
                              aria-label={`Supporting notes for ${q.questionId}`}
                              rows={2}
                              value={noteDraft}
                              onChange={(e) =>
                                setQNoteDrafts((prev) => ({
                                  ...prev,
                                  [q.questionId]: e.target.value,
                                }))
                              }
                              placeholder="Supporting notes or follow-up details..."
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                onUpdateQuestionReview(q.questionId, {
                                  clientAnswer: answerDraft.trim(),
                                  supportingNotes: noteDraft.trim() || undefined,
                                  responseStatus: 'answered',
                                  answerDate: new Date().toISOString(),
                                })
                              }
                            >
                              Record Answer
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                onUpdateQuestionReview(q.questionId, {
                                  responseStatus: 'needs_follow_up',
                                  supportingNotes: noteDraft.trim() || undefined,
                                })
                              }
                            >
                              Needs Follow-up
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                onUpdateQuestionReview(q.questionId, {
                                  responseStatus: 'deferred',
                                })
                              }
                            >
                              Defer
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingQuestionId(q.questionId);
                                setQDraftTitle(review?.editedTitle ?? q.questionTitle);
                                setQDraftText(review?.editedText ?? q.questionText);
                              }}
                            >
                              Edit
                            </Button>
                            <select
                              aria-label={`Approval status for ${q.questionId}`}
                              value={approval}
                              onChange={(e) =>
                                onUpdateQuestionReview(q.questionId, {
                                  approvalStatus: e.target.value as ApprovalStatus,
                                })
                              }
                              className="h-8 rounded border border-border bg-background px-2 text-xs"
                            >
                              <option value="pending_review">Pending Review</option>
                              <option value="approved">Approved</option>
                              <option value="rejected">Rejected</option>
                              <option value="needs_client_clarification">Needs Clarification</option>
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            ) : null}

            {activeTab === 'dod' ? (
              <div className="space-y-4">
                <div className="space-y-2 rounded-md border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <p className="font-semibold text-foreground">
                      Completion Progress: {dodStats.completed} / {dodStats.total - dodStats.waived}{' '}
                      active items ({dodStats.pct}%)
                    </p>
                    <p className="text-muted-foreground">
                      Blocked: {dodStats.blocked} · Needs Review: {dodStats.needsReview} · Waived:{' '}
                      {dodStats.waived}
                    </p>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{ width: `${dodStats.pct}%` }}
                    />
                  </div>
                </div>

                {dodGuardMessage ? (
                  <div
                    role="alert"
                    className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                  >
                    {dodGuardMessage}
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-1.5">
                  {(['ALL', 'requirement', 'deliverable', 'project'] as const).map((level) => (
                    <Button
                      key={level}
                      type="button"
                      size="sm"
                      variant={dodLevelFilter === level ? 'default' : 'outline'}
                      onClick={() => setDodLevelFilter(level)}
                    >
                      {level === 'ALL' ? 'All Levels' : `${labelize(level)} Level`}
                    </Button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {visibleDoDItems.map((item) => {
                    const review = dodReviews[item.dodItemId];
                    const status: DoDCompletionStatus = review?.status ?? item.status;
                    const approval: ApprovalStatus = review?.approvalStatus ?? item.approvalStatus;

                    return (
                      <div
                        key={item.dodItemId}
                        className="rounded-md border border-border bg-background p-3 text-xs space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                                {item.dodItemId}
                              </span>
                              {review?.editedTitle ?? item.title}
                            </p>
                            <p className="text-muted-foreground">
                              {review?.editedDescription ?? item.description}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5 text-[11px]">
                            <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-medium">
                              {labelize(item.level)}
                            </span>
                            <span className="rounded border border-border bg-background px-1.5 py-0.5">
                              {item.verificationMethod}
                            </span>
                          </div>
                        </div>

                        <p className="text-muted-foreground">
                          <strong>Evidence required:</strong> {item.evidenceRequired}
                        </p>
                        {item.prerequisiteDeliverableIds.length > 0 ? (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Prerequisite deliverables: {item.prerequisiteDeliverableIds.join(', ')}
                          </p>
                        ) : null}
                        {review?.waiverRationale ? (
                          <p className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-amber-900">
                            <strong>Waiver rationale:</strong> {review.waiverRationale}
                          </p>
                        ) : null}

                        {waiverPromptId === item.dodItemId ? (
                          <div className="space-y-2 rounded border border-amber-200 bg-amber-50 p-2.5">
                            <label
                              htmlFor={`${item.dodItemId}-waiver-input`}
                              className="font-medium text-amber-900"
                            >
                              Rationale required to waive this DoD item
                            </label>
                            <input
                              id={`${item.dodItemId}-waiver-input`}
                              value={waiverRationaleDraft}
                              onChange={(e) => setWaiverRationaleDraft(e.target.value)}
                              placeholder="Document stakeholder approval and reason for waiving..."
                              className="w-full rounded border border-amber-300 bg-background px-2 py-1 text-xs"
                            />
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                size="sm"
                                disabled={!waiverRationaleDraft.trim()}
                                onClick={() => {
                                  onUpdateDoDReview(item.dodItemId, {
                                    status: 'waived',
                                    waiverRationale: waiverRationaleDraft.trim(),
                                  });
                                  setWaiverPromptId(null);
                                  setWaiverRationaleDraft('');
                                }}
                              >
                                Confirm Waiver
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setWaiverPromptId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Completion status for ${item.dodItemId}`}
                            value={status}
                            onChange={(e) =>
                              handleDoDStatusChange(
                                item.dodItemId,
                                e.target.value as DoDCompletionStatus,
                              )
                            }
                            className="h-8 rounded border border-border bg-background px-2 text-xs"
                          >
                            <option value="not_started">Not Started</option>
                            <option value="in_progress">In Progress</option>
                            <option value="completed">Completed</option>
                            <option value="blocked">Blocked</option>
                            <option value="waived">Waived</option>
                            <option value="needs_review">Needs Review</option>
                          </select>
                          <select
                            aria-label={`Approval status for ${item.dodItemId}`}
                            value={approval}
                            onChange={(e) =>
                              onUpdateDoDReview(item.dodItemId, {
                                approvalStatus: e.target.value as ApprovalStatus,
                              })
                            }
                            className="h-8 rounded border border-border bg-background px-2 text-xs"
                          >
                            <option value="pending_review">Pending Review</option>
                            <option value="approved">Approved</option>
                            <option value="rejected">Rejected</option>
                            <option value="needs_client_clarification">Needs Review</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {activeTab === 'traceability' ? (
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Requirement</th>
                      <th className="px-3 py-2 font-medium">Priority</th>
                      <th className="px-3 py-2 font-medium">Acceptance Criteria</th>
                      <th className="px-3 py-2 font-medium">Deliverables</th>
                      <th className="px-3 py-2 font-medium">Questions</th>
                      <th className="px-3 py-2 font-medium">DoD Items</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {report.traceability.map((row) => (
                      <tr key={row.requirementId}>
                        <td className="px-3 py-2">
                          <span className="font-mono font-semibold text-foreground">
                            {row.requirementId}
                          </span>{' '}
                          <span className="text-muted-foreground">{row.requirementTitle}</span>
                        </td>
                        <td className="px-3 py-2">{labelize(row.priority)}</td>
                        <td className="px-3 py-2 font-mono">
                          {row.acceptanceCriteriaIds.join(', ') || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {row.deliverableIds.join(', ') || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {row.questionIds.join(', ') || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {row.dodItemIds.join(', ') || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </CardContent>
        ) : null}
      </Card>
    </section>
  );
}
