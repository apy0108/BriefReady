import type {
  ApprovalStatus,
  DuplicateReviewAction,
  RefinedRequirement,
  RequirementRefinementReport,
} from '@briefready/shared-types';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

export interface RequirementRefinementPanelProps {
  report: RequirementRefinementReport | null;
  isRefining: boolean;
  refinementError: string | null;
  approvals: Record<string, ApprovalStatus>;
  userEdits: Record<string, string>;
  duplicateDecisions: Record<string, DuplicateReviewAction>;
  onRunRefinement: () => void;
  onSetApproval: (refId: string, status: ApprovalStatus) => void;
  onSetEdit: (refId: string, value: string) => void;
  onSetDuplicateDecision: (dupId: string, action: DuplicateReviewAction) => void;
}

const APPROVAL_LABELS: Record<ApprovalStatus, string> = {
  pending_review: 'Pending review',
  approved: 'Approved',
  rejected: 'Rejected',
  needs_client_clarification: 'Needs client clarification',
};

const DUPLICATE_ACTION_LABELS: Record<DuplicateReviewAction, string> = {
  keep_separate: 'Keep separate',
  merge_proposal: 'Merge proposal',
  not_duplicate: 'Mark as not duplicate',
  needs_review: 'Needs review',
};

function RefinedRequirementCard({
  item,
  expanded,
  approval,
  editedText,
  onToggle,
  onSetApproval,
  onSetEdit,
}: {
  item: RefinedRequirement;
  expanded: boolean;
  approval: ApprovalStatus;
  editedText: string | undefined;
  onToggle: () => void;
  onSetApproval: (status: ApprovalStatus) => void;
  onSetEdit: (value: string) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(editedText ?? item.refinedDescription);

  const displayDescription = editedText ?? item.refinedDescription;

  return (
    <article className="rounded-md border border-border bg-card text-xs">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full flex-wrap items-center gap-2 p-3.5 text-left hover:bg-surface-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span className="font-mono text-[11px] text-muted-foreground">
          {item.originalRequirementId}
        </span>
        <span className="font-semibold text-foreground">{item.refinedTitle}</span>
        <span className="rounded-sm border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium capitalize text-foreground">
          {item.refinementStatus.replaceAll('_', ' ')}
        </span>
        <span className="rounded-sm border border-border bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
          {item.requirementType.replaceAll('_', ' ')}
        </span>
        <span className="ml-auto rounded-sm border border-primary/30 bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-primary">
          {APPROVAL_LABELS[approval]}
        </span>
      </button>

      {expanded ? (
        <div className="space-y-3 border-t border-border px-4 pb-4 pt-3 pl-9">
          {/* Original vs Refined Comparison */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1 rounded-sm border border-border bg-background p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Original ({item.originalClassification})
              </p>
              <p className="font-medium text-foreground">{item.title}</p>
              <p className="text-muted-foreground">{item.originalDescription}</p>
            </div>
            <div className="space-y-1 rounded-sm border border-primary/30 bg-surface-subtle/60 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                {editedText !== undefined ? 'User-Edited Wording' : 'AI Suggested Refined Wording'}
              </p>
              <p className="font-medium text-foreground">{item.refinedTitle}</p>
              <p className="text-foreground">{displayDescription}</p>
              {editedText !== undefined ? (
                <p className="pt-1 text-[10px] italic text-muted-foreground">
                  AI suggestion preserved: {item.refinedDescription}
                </p>
              ) : null}
            </div>
          </div>

          <p className="text-muted-foreground">
            <strong className="text-foreground">Refinement rationale:</strong>{' '}
            {item.refinementRationale}
          </p>

          <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            <span>
              <strong className="text-foreground">Evidence status:</strong> {item.evidenceStatus}
            </span>
            <span>
              <strong className="text-foreground">Atomicity:</strong>{' '}
              {item.atomicityStatus.replaceAll('_', ' ')}
            </span>
            <span>
              <strong className="text-foreground">Sources:</strong>{' '}
              {item.sourceIds.length > 0 ? item.sourceIds.join(', ') : 'None'}
            </span>
            {item.parentRequirementId ? (
              <span>
                <strong className="text-foreground">Parent:</strong> {item.parentRequirementId}
              </span>
            ) : null}
          </div>

          {/* Quality scores (with visible explanations — AI-assisted estimates) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ['Clarity', item.qualityAssessment.clarity],
                ['Completeness', item.qualityAssessment.completeness],
                ['Consistency', item.qualityAssessment.consistency],
                ['Testability', item.qualityAssessment.testability],
                ['Feasibility', item.qualityAssessment.feasibility],
                ['Traceability', item.qualityAssessment.traceability],
                ['Atomicity', item.qualityAssessment.atomicity],
                ['Unambiguity', item.qualityAssessment.unambiguity],
              ] as const
            ).map(([label, dim]) => (
              <div
                key={label}
                className="space-y-0.5 rounded-sm border border-border bg-background px-2.5 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-medium text-muted-foreground">{label}</p>
                  <p className="font-semibold tabular-nums text-foreground">
                    {dim.score === 0 ? 'N/A' : `${dim.score}/5`}
                  </p>
                </div>
                <p className="text-[10px] leading-snug text-muted-foreground">{dim.explanation}</p>
              </div>
            ))}
          </div>

          {item.qualityIssues.length > 0 ? (
            <div className="space-y-1">
              <p className="font-medium text-foreground">Quality Issues</p>
              <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                {item.qualityIssues.map((qi, idx) => (
                  <li key={`${item.id}-qi-${idx}`}>
                    <span className="font-mono text-[10px] text-unclear">{qi.code}</span>:{' '}
                    {qi.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {item.proposedAcceptanceCriteria.length > 0 ? (
            <div className="space-y-1.5">
              <p className="font-medium text-foreground">Acceptance Criteria</p>
              <ul className="space-y-1">
                {item.proposedAcceptanceCriteria.map((ac) => (
                  <li
                    key={ac.id}
                    className="rounded-sm border border-border bg-background px-2.5 py-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'rounded-sm border px-1.5 py-0.5 text-[10px] font-medium',
                          ac.status === 'established'
                            ? 'border-confirmed-border bg-confirmed-bg text-confirmed'
                            : 'border-unclear-border bg-unclear-bg text-unclear',
                        )}
                      >
                        {ac.status === 'established'
                          ? 'Established'
                          : 'Proposed – Requires Client Approval'}
                      </span>
                      <span className="text-foreground">{ac.statement}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {item.clarificationNeeded && item.clarificationQuestion ? (
            <div className="rounded-sm border border-unclear-border bg-unclear-bg px-2.5 py-2 text-foreground">
              <p className="font-medium text-unclear">Clarification Required</p>
              <p className="mt-0.5">{item.clarificationQuestion}</p>
              {item.clarificationWhyItMatters ? (
                <p className="mt-0.5 text-muted-foreground">
                  Why it matters: {item.clarificationWhyItMatters}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Manual edit box */}
          {isEditing ? (
            <div className="space-y-2 rounded-sm border border-border bg-background p-2.5">
              <Textarea
                aria-label={`Edit refined wording for ${item.originalRequirementId}`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={3}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    onSetEdit(draft);
                    setIsEditing(false);
                  }}
                >
                  Save Edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDraft(displayDescription);
                    setIsEditing(false);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          {/* Approval workflow controls */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5">
            <span className="text-[11px] text-muted-foreground">Review decision:</span>
            {(
              ['approved', 'rejected', 'needs_client_clarification', 'pending_review'] as const
            ).map((status) => (
              <Button
                key={status}
                type="button"
                size="sm"
                variant={approval === status ? 'default' : 'outline'}
                className="h-6 px-2 text-[10px]"
                onClick={() => onSetApproval(status)}
              >
                {APPROVAL_LABELS[status]}
              </Button>
            ))}
            {!isEditing ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="ml-auto h-6 px-2 text-[10px]"
                onClick={() => {
                  setDraft(displayDescription);
                  setIsEditing(true);
                }}
              >
                Edit Wording
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}

export function RequirementRefinementPanel({
  report,
  isRefining,
  refinementError,
  approvals,
  userEdits,
  duplicateDecisions,
  onRunRefinement,
  onSetApproval,
  onSetEdit,
  onSetDuplicateDecision,
}: RequirementRefinementPanelProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section
      className="space-y-4 border-t border-border pt-6"
      aria-label="Requirement Classification & Refinement"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
            <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>Requirement Classification &amp; Refinement</span>
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Improves clarity, checks atomicity and overlap, proposes testable acceptance criteria,
            and preserves Phase 5 evidence verification. Uses additional AI quota.
          </p>
        </div>

        <Button type="button" onClick={onRunRefinement} disabled={isRefining}>
          {isRefining ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Refining Requirements…</span>
            </>
          ) : (
            <span>
              {refinementError
                ? 'Retry Refinement'
                : report
                  ? 'Re-run Refinement'
                  : 'Run Refinement'}
            </span>
          )}
        </Button>
      </div>

      {isRefining ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-border bg-surface-subtle px-3.5 py-2.5 text-xs text-muted-foreground"
        >
          <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
          <span>
            Refining requirements with Gemini — evaluating quality dimensions, duplicates,
            atomicity, and acceptance criteria. Larger projects may take 1–2 minutes; existing
            results stay preserved while this runs.
          </span>
        </div>
      ) : null}

      {refinementError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-missing-border bg-missing-bg px-3.5 py-2.5 text-xs text-missing"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {refinementError} Your earlier project context, discovered requirements, and evidence
            verification results remain intact.
          </span>
        </div>
      ) : null}

      {!report ? (
        <Card>
          <CardContent className="p-5 text-xs text-muted-foreground">
            Click <strong className="text-foreground">Run Refinement</strong> after evidence
            verification to assess requirement quality, improve vague wording, spot duplicates, and
            draft proposed acceptance criteria. All refinements remain suggestions until approved.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {report.isStale ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-unclear-border bg-unclear-bg px-3.5 py-2.5 text-xs text-unclear"
            >
              <span className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                This refinement report is stale because upstream source or evidence data changed.
              </span>
              <Button type="button" variant="outline" size="sm" onClick={onRunRefinement}>
                Reassess Now
              </Button>
            </div>
          ) : null}

          {/* A. Refinement Overview */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {[
              {
                label: 'Assessed',
                count: report.summary.totalAssessed,
                tip: 'Total refined requirement records evaluated in this report.',
              },
              {
                label: 'Needs Refinement',
                count: report.summary.needingRefinement,
                tip: 'Requirements whose refinementStatus is anything other than "unchanged".',
              },
              {
                label: 'Ready for Review',
                count: report.summary.readyForReview,
                tip: 'Requirements requiring human/client approval (clarification, refinement, unconfirmed, or proposed criteria).',
              },
              {
                label: 'Potential Duplicates',
                count: report.summary.potentialDuplicates,
                tip: 'Unique duplicate or overlapping requirement pairs flagged for manual review (never auto-merged).',
              },
              {
                label: 'Compound',
                count: report.summary.compoundRequirements,
                tip: 'Requirements combining multiple independent behaviors (atomicityStatus === "compound").',
              },
              {
                label: 'Needs Clarification',
                count: report.summary.requiringClarification,
                tip: 'Requirements where clarificationNeeded is true.',
              },
              {
                label: 'With Criteria',
                count: report.summary.withAcceptanceCriteria,
                tip: 'Requirements that have at least one established or proposed acceptance criterion.',
              },
            ].map((stat) => (
              <div
                key={stat.label}
                title={stat.tip}
                className="rounded-md border border-border bg-card p-3"
              >
                <p className="text-[11px] font-medium text-muted-foreground">{stat.label}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                  {stat.count}
                </p>
              </div>
            ))}
          </div>

          {/* B. Quality Dashboard */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">
                Requirement Quality Assessment (AI-assisted 1–5 estimate)
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
              {(
                [
                  ['Clarity', report.summary.qualityAverages.clarity],
                  ['Completeness', report.summary.qualityAverages.completeness],
                  ['Consistency', report.summary.qualityAverages.consistency],
                  ['Testability', report.summary.qualityAverages.testability],
                  ['Feasibility', report.summary.qualityAverages.feasibility],
                  ['Traceability', report.summary.qualityAverages.traceability],
                ] as const
              ).map(([label, score]) => (
                <div key={label} className="rounded-sm border border-border bg-background p-2.5">
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                    {score === null ? 'N/A' : `${score}/5`}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* C & D. Refined Requirements Explorer */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground">Refined Requirements Explorer</h3>
            {report.refinedRequirements.map((item) => (
              <RefinedRequirementCard
                key={item.id}
                item={item}
                expanded={expandedIds.has(item.id)}
                approval={approvals[item.id] ?? 'pending_review'}
                editedText={userEdits[item.id]}
                onToggle={() => toggleExpanded(item.id)}
                onSetApproval={(status) => onSetApproval(item.id, status)}
                onSetEdit={(value) => onSetEdit(item.id, value)}
              />
            ))}
          </div>

          {/* E. Duplicate & Overlap Review */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                {report.duplicateCandidates.length === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-confirmed" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-unclear" aria-hidden="true" />
                )}
                <span>Duplicate &amp; Overlap Review ({report.duplicateCandidates.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {report.duplicateCandidates.length === 0 ? (
                <p className="text-muted-foreground">No duplicate or overlapping candidates found.</p>
              ) : (
                report.duplicateCandidates.map((dup) => {
                  const chosen = duplicateDecisions[dup.id];
                  return (
                    <div
                      key={dup.id}
                      className="space-y-1.5 rounded-sm border border-border bg-background px-3 py-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-medium text-foreground">
                          {dup.requirementIdA} ↔ {dup.requirementIdB}
                        </span>
                        <span className="rounded-sm border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {dup.detectionMethod === 'deterministic_exact'
                            ? 'Exact match'
                            : 'Semantic overlap'}
                        </span>
                        {chosen ? (
                          <span className="ml-auto rounded-sm border border-primary/30 bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-primary">
                            Decision: {DUPLICATE_ACTION_LABELS[chosen]}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-foreground">{dup.overlapExplanation}</p>
                      <p className="text-muted-foreground">{dup.scopeComparison}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(
                          [
                            'keep_separate',
                            'merge_proposal',
                            'not_duplicate',
                            'needs_review',
                          ] as const
                        ).map((action) => (
                          <Button
                            key={action}
                            type="button"
                            size="sm"
                            variant={chosen === action ? 'default' : 'outline'}
                            className="h-6 px-2 text-[10px]"
                            onClick={() => onSetDuplicateDecision(dup.id, action)}
                          >
                            {DUPLICATE_ACTION_LABELS[action]}
                          </Button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  );
}
