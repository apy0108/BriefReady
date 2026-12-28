import type {
  DependencyApproval,
  DependencyApprovalStatus,
  MoSCoWCategory,
  PriorityApproval,
  PriorityApprovalStatus,
  RequirementPrioritisationReport,
  RequirementPriority,
} from '@briefready/shared-types';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  GitBranch,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface RequirementPrioritisationPanelProps {
  report: RequirementPrioritisationReport | null;
  isPrioritising: boolean;
  prioritisationError: string | null;
  priorityApprovals: Record<string, PriorityApproval>;
  dependencyApprovals: Record<string, DependencyApproval>;
  sequenceAccepted: boolean;
  onRunPrioritisation: () => void;
  onSetPriorityApproval: (
    requirementId: string,
    patch: {
      status: PriorityApprovalStatus;
      selectedPriority?: RequirementPriority;
      selectedMoSCoW?: MoSCoWCategory;
      rationale?: string;
    },
  ) => void;
  onSetDependencyApproval: (
    dependencyId: string,
    status: DependencyApprovalStatus,
    rationale?: string,
  ) => void;
  onSetSequenceAccepted: (accepted: boolean) => void;
}

const PRIORITY_STYLES: Record<RequirementPriority, string> = {
  critical: 'border-missing-border bg-missing-bg text-missing',
  high: 'border-unclear-border bg-unclear-bg text-unclear',
  medium: 'border-border bg-surface-subtle text-foreground',
  low: 'border-border bg-background text-muted-foreground',
  deferred: 'border-border bg-background text-muted-foreground',
};

const MOSCOW_LABELS: Record<MoSCoWCategory, string> = {
  must_have: 'Must Have',
  should_have: 'Should Have',
  could_have: 'Could Have',
  wont_have_for_now: "Won't Have for Now",
};

export function RequirementPrioritisationPanel({
  report,
  isPrioritising,
  prioritisationError,
  priorityApprovals,
  dependencyApprovals,
  sequenceAccepted,
  onRunPrioritisation,
  onSetPriorityApproval,
  onSetDependencyApproval,
  onSetSequenceAccepted,
}: RequirementPrioritisationPanelProps) {
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | RequirementPriority>('ALL');
  const [moscowFilter, setMoscowFilter] = useState<'ALL' | MoSCoWCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'blocked' | 'independent'>('ALL');
  const [postponedIds, setPostponedIds] = useState<Set<string>>(() => new Set());
  const [whatIfPriorities, setWhatIfPriorities] = useState<Record<string, RequirementPriority>>(
    {},
  );

  const filteredAssessments = useMemo(() => {
    if (!report) return [];
    return report.assessments.filter((a) => {
      const effectivePriority =
        priorityApprovals[a.requirementId]?.selectedPriority ?? a.priority;
      const effectiveMoscow = priorityApprovals[a.requirementId]?.selectedMoSCoW ?? a.moscow;
      if (priorityFilter !== 'ALL' && effectivePriority !== priorityFilter) return false;
      if (moscowFilter !== 'ALL' && effectiveMoscow !== moscowFilter) return false;
      if (statusFilter === 'blocked' && !a.isBlocked) return false;
      if (statusFilter === 'independent' && !a.isIndependent) return false;
      return true;
    });
  }, [moscowFilter, priorityApprovals, priorityFilter, report, statusFilter]);

  // Temporary What-If impact computation (NEVER mutates original report!)
  const whatIfImpact = useMemo(() => {
    if (!report) return { affected: [] as string[], newlyBlocked: [] as string[] };
    const newlyBlocked = new Set<string>();
    const affected = new Set<string>();

    for (const id of postponedIds) {
      affected.add(id);
      for (const edge of report.dependencyGraph.edges) {
        if (
          (edge.relationshipType === 'depends_on' || edge.relationshipType === 'requires') &&
          edge.targetId === id
        ) {
          newlyBlocked.add(edge.sourceId);
          affected.add(edge.sourceId);
        } else if (edge.relationshipType === 'blocks' && edge.sourceId === id) {
          newlyBlocked.add(edge.targetId);
          affected.add(edge.targetId);
        }
      }
    }
    for (const id of Object.keys(whatIfPriorities)) {
      affected.add(id);
    }

    return {
      affected: Array.from(affected),
      newlyBlocked: Array.from(newlyBlocked),
    };
  }, [postponedIds, report, whatIfPriorities]);

  const titleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of report?.assessments ?? []) map.set(a.requirementId, a.title);
    return map;
  }, [report?.assessments]);

  function togglePostponed(reqId: string) {
    setPostponedIds((prev) => {
      const next = new Set(prev);
      if (next.has(reqId)) next.delete(reqId);
      else next.add(reqId);
      return next;
    });
  }

  return (
    <section
      className="space-y-4 border-t border-border pt-6"
      aria-label="Prioritisation & Dependency Analysis"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
            <GitBranch className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>Prioritisation &amp; Dependency Analysis</span>
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Scores priority deterministically, validates dependency cycles, sequences implementation
            stages, and supports temporary what-if planning. Uses additional AI quota.
          </p>
        </div>

        <Button type="button" onClick={onRunPrioritisation} disabled={isPrioritising}>
          {isPrioritising ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Prioritising…</span>
            </>
          ) : (
            <span>
              {prioritisationError
                ? 'Retry Prioritisation'
                : report
                  ? 'Re-run Prioritisation'
                  : 'Run Prioritisation'}
            </span>
          )}
        </Button>
      </div>

      {prioritisationError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-missing-border bg-missing-bg px-3.5 py-2.5 text-xs text-missing"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {prioritisationError} Phases 3–6 results remain intact and unchanged.
          </span>
        </div>
      ) : null}

      {!report ? (
        <Card>
          <CardContent className="p-5 text-xs text-muted-foreground">
            Click <strong className="text-foreground">Run Prioritisation</strong> after Phase 6
            refinement to compute weighted priorities, MoSCoW categories, dependency graph cycles,
            and the recommended implementation sequence.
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
                This prioritisation report is stale because upstream source, verification, or
                refinement data changed.
              </span>
              <Button type="button" variant="outline" size="sm" onClick={onRunPrioritisation}>
                Re-run Now
              </Button>
            </div>
          ) : null}

          {/* A. Prioritisation Overview */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {[
              { label: 'Total', count: report.summary.totalRequirements, cls: 'text-foreground' },
              { label: 'Critical', count: report.summary.critical, cls: 'text-missing' },
              { label: 'High', count: report.summary.high, cls: 'text-unclear' },
              { label: 'Medium', count: report.summary.medium, cls: 'text-foreground' },
              { label: 'Low', count: report.summary.low, cls: 'text-muted-foreground' },
              { label: 'Deferred', count: report.summary.deferred, cls: 'text-muted-foreground' },
              { label: 'Needs Review', count: report.summary.needsReview, cls: 'text-unclear' },
              { label: 'Blocked', count: report.summary.blocked, cls: 'text-missing' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-md border border-border bg-card p-3">
                <p className="text-[11px] font-medium text-muted-foreground">{stat.label}</p>
                <p className={cn('mt-1 text-xl font-semibold tabular-nums', stat.cls)}>
                  {stat.count}
                </p>
              </div>
            ))}
          </div>

          {/* Cycle / validation warnings */}
          {report.dependencyGraph.validationIssues.length > 0 ? (
            <div className="space-y-1.5 rounded-md border border-unclear-border bg-unclear-bg px-3.5 py-2.5 text-xs text-foreground">
              <p className="flex items-center gap-1.5 font-semibold text-unclear">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Dependency Validation Issues ({report.dependencyGraph.validationIssues.length})
              </p>
              <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
                {report.dependencyGraph.validationIssues.map((vi) => (
                  <li key={vi.id}>
                    <span className="font-mono text-[10px] text-unclear">{vi.issueType}</span>:{' '}
                    {vi.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* B. Priority Explorer */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">Priority Explorer</CardTitle>
                <div className="flex flex-wrap gap-2 text-xs">
                  <select
                    aria-label="Filter by priority"
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | RequirementPriority)}
                    className="h-7 rounded-md border border-border bg-card px-2 text-xs"
                  >
                    <option value="ALL">All priorities</option>
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                    <option value="deferred">Deferred</option>
                  </select>
                  <select
                    aria-label="Filter by MoSCoW"
                    value={moscowFilter}
                    onChange={(e) => setMoscowFilter(e.target.value as 'ALL' | MoSCoWCategory)}
                    className="h-7 rounded-md border border-border bg-card px-2 text-xs"
                  >
                    <option value="ALL">All MoSCoW</option>
                    <option value="must_have">Must Have</option>
                    <option value="should_have">Should Have</option>
                    <option value="could_have">Could Have</option>
                    <option value="wont_have_for_now">Won&apos;t Have</option>
                  </select>
                  <select
                    aria-label="Filter by dependency status"
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as 'ALL' | 'blocked' | 'independent')
                    }
                    className="h-7 rounded-md border border-border bg-card px-2 text-xs"
                  >
                    <option value="ALL">All nodes</option>
                    <option value="blocked">Blocked only</option>
                    <option value="independent">Independent only</option>
                  </select>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {filteredAssessments.map((item) => {
                const approval = priorityApprovals[item.requirementId];
                const effectivePriority = approval?.selectedPriority ?? item.priority;
                const effectiveMoscow = approval?.selectedMoSCoW ?? item.moscow;
                return (
                  <article
                    key={item.requirementId}
                    className="space-y-2 rounded-sm border border-border bg-background p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {item.requirementId}
                      </span>
                      <span className="font-semibold text-foreground">{item.title}</span>
                      <span
                        className={cn(
                          'rounded-sm border px-1.5 py-0.5 text-[10px] font-medium capitalize',
                          PRIORITY_STYLES[effectivePriority],
                        )}
                      >
                        {effectivePriority}
                        {item.priorityScore !== null ? ` (${item.priorityScore.toFixed(2)})` : ''}
                      </span>
                      <span className="rounded-sm border border-border bg-card px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                        {MOSCOW_LABELS[effectiveMoscow]}
                      </span>
                      <span className="rounded-sm border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        Evidence: {item.evidenceConfidence}
                      </span>
                      <span className="rounded-sm border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] capitalize text-muted-foreground">
                        Effort: {item.effort.replace('_', ' ')}
                      </span>
                      {approval ? (
                        <span className="ml-auto rounded-sm border border-primary/30 bg-surface-subtle px-2 py-0.5 text-[10px] font-medium capitalize text-primary">
                          User: {approval.status}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-muted-foreground">{item.scoreBreakdown}</p>
                    <p className="text-muted-foreground">
                      <strong className="text-foreground">AI rationale:</strong>{' '}
                      {item.priorityRationale}
                    </p>
                    {approval?.selectedPriority && approval.selectedPriority !== item.priority ? (
                      <p className="text-[11px] italic text-muted-foreground">
                        AI recommended <strong className="text-foreground">{item.priority}</strong>{' '}
                        (preserved separately).
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={approval?.status === 'accepted' ? 'default' : 'outline'}
                        className="h-6 px-2 text-[10px]"
                        onClick={() =>
                          onSetPriorityApproval(item.requirementId, {
                            status: 'accepted',
                            selectedPriority: item.priority,
                            selectedMoSCoW: item.moscow,
                          })
                        }
                      >
                        Accept AI Priority
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={approval?.status === 'deferred' ? 'default' : 'outline'}
                        className="h-6 px-2 text-[10px]"
                        onClick={() =>
                          onSetPriorityApproval(item.requirementId, {
                            status: 'deferred',
                            selectedPriority: 'deferred',
                          })
                        }
                      >
                        Defer
                      </Button>
                      <select
                        aria-label={`Override priority for ${item.requirementId}`}
                        value={effectivePriority}
                        onChange={(e) =>
                          onSetPriorityApproval(item.requirementId, {
                            status: 'overridden',
                            selectedPriority: e.target.value as RequirementPriority,
                          })
                        }
                        className="h-6 rounded-sm border border-border bg-card px-1.5 text-[10px]"
                      >
                        <option value="critical">Override: Critical</option>
                        <option value="high">Override: High</option>
                        <option value="medium">Override: Medium</option>
                        <option value="low">Override: Low</option>
                        <option value="deferred">Override: Deferred</option>
                      </select>
                      <Button
                        type="button"
                        size="sm"
                        variant={postponedIds.has(item.requirementId) ? 'default' : 'outline'}
                        className="ml-auto h-6 px-2 text-[10px]"
                        onClick={() => togglePostponed(item.requirementId)}
                      >
                        {postponedIds.has(item.requirementId)
                          ? 'What-If: Postponed'
                          : 'What-If: Postpone'}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </CardContent>
          </Card>

          {/* C. Dependency Graph & List */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">
                Dependency Graph &amp; Relationships ({report.dependencyGraph.edges.length} edges)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {report.dependencyGraph.edges.length === 0 ? (
                <p className="text-muted-foreground">No dependencies identified.</p>
              ) : (
                report.dependencyGraph.edges.map((edge) => {
                  const depApp = dependencyApprovals[edge.id];
                  return (
                    <div
                      key={edge.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-background px-3 py-2"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {edge.sourceId}
                          </span>
                          <span>{titleById.get(edge.sourceId) ?? edge.sourceId}</span>
                          <span className="rounded-sm border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] text-primary">
                            {edge.relationshipType.replace('_', ' ')}
                          </span>
                          <ArrowRight className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                          <span>{titleById.get(edge.targetId) ?? edge.targetId}</span>
                          <span
                            className={cn(
                              'rounded-sm border px-1.5 py-0.5 text-[10px]',
                              edge.origin === 'explicit'
                                ? 'border-confirmed-border bg-confirmed-bg text-confirmed'
                                : 'border-unclear-border bg-unclear-bg text-unclear',
                            )}
                          >
                            {edge.origin}
                          </span>
                        </div>
                        <p className="text-muted-foreground">{edge.explanation}</p>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(['accepted', 'rejected', 'needs_clarification'] as const).map((status) => (
                          <Button
                            key={status}
                            type="button"
                            size="sm"
                            variant={depApp?.status === status ? 'default' : 'outline'}
                            className="h-6 px-2 text-[10px] capitalize"
                            onClick={() => onSetDependencyApproval(edge.id, status)}
                          >
                            {status.replace('_', ' ')}
                          </Button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* D. Implementation Roadmap */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">
                  Recommended Implementation Sequence
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant={sequenceAccepted ? 'default' : 'outline'}
                  onClick={() => onSetSequenceAccepted(!sequenceAccepted)}
                >
                  {sequenceAccepted ? 'Sequence Accepted' : 'Accept Sequence'}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">{report.implementationSequence.note}</p>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {report.implementationSequence.stages.map((stage) => (
                <div
                  key={stage.stageName}
                  className="space-y-1.5 rounded-sm border border-border bg-background p-3"
                >
                  <p className="font-semibold text-foreground">
                    Stage {stage.order}: {stage.stageName}
                  </p>
                  <ul className="space-y-1">
                    {stage.items.map((item) => (
                      <li key={item.requirementId} className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {item.requirementId}
                        </span>
                        <span className="font-medium text-foreground">{item.title}</span>
                        {item.isBlocked ? (
                          <span className="rounded-sm border border-missing-border bg-missing-bg px-1.5 py-0.5 text-[10px] text-missing">
                            Blocked
                          </span>
                        ) : null}
                        {item.clarificationRequired ? (
                          <span className="rounded-sm border border-unclear-border bg-unclear-bg px-1.5 py-0.5 text-[10px] text-unclear">
                            Needs clarification
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* E. What-If Impact Summary (temporary, non-destructive) */}
          {postponedIds.size > 0 || Object.keys(whatIfPriorities).length > 0 ? (
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm font-semibold">
                    What-If Scenario Impact (Temporary)
                  </CardTitle>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPostponedIds(new Set());
                      setWhatIfPriorities({});
                    }}
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset Scenario</span>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                <p className="text-muted-foreground">
                  Temporary simulation only — does not overwrite the original Phase 7 assessment.
                </p>
                <p className="text-foreground">
                  <strong>Postponed:</strong> {Array.from(postponedIds).join(', ') || 'None'}
                </p>
                <p className="text-missing">
                  <strong>Newly blocked dependents:</strong>{' '}
                  {whatIfImpact.newlyBlocked.length > 0
                    ? whatIfImpact.newlyBlocked.join(', ')
                    : 'None'}
                </p>
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}
    </section>
  );
}
