import type {
  DiscoveredRequirement,
  DiscoveryImportance,
  DiscoveryStatus,
  RelationshipType,
  RequirementDiscoveryData,
} from '@briefready/shared-types';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  Lightbulb,
  Loader2,
  Quote,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type DiscoveryFilter = 'all' | DiscoveryStatus;

export interface RequirementDiscoveryPanelProps {
  discovery: RequirementDiscoveryData | null;
  isDiscovering: boolean;
  discoveryError: string | null;
  onRunDiscovery: () => void;
}

const IMPORTANCE_STYLES: Record<DiscoveryImportance, string> = {
  critical: 'border-missing-border bg-missing-bg text-missing',
  high: 'border-missing-border bg-missing-bg text-missing',
  medium: 'border-unclear-border bg-unclear-bg text-unclear',
  low: 'border-border bg-surface-subtle text-muted-foreground',
};

const RELATIONSHIP_LABELS: Record<RelationshipType, string> = {
  depends_on: 'Depends on',
  requires: 'Requires',
  blocks: 'Blocks',
  conflicts_with: 'Conflicts with',
  supports: 'Supports',
};

function DiscoveryStatusBadge({ status }: { status: DiscoveryStatus }) {
  if (status === 'confirmed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-confirmed-border bg-confirmed-bg px-2 py-0.5 text-[11px] font-medium text-confirmed">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Confirmed
      </span>
    );
  }
  if (status === 'unclear') {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-unclear-border bg-unclear-bg px-2 py-0.5 text-[11px] font-medium text-unclear">
        <HelpCircle className="h-3 w-3" aria-hidden="true" />
        Unclear
      </span>
    );
  }
  if (status === 'inferred') {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-foreground">
        <Lightbulb className="h-3 w-3 text-primary" aria-hidden="true" />
        Inferred
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-missing-border bg-missing-bg px-2 py-0.5 text-[11px] font-medium text-missing">
      <AlertCircle className="h-3 w-3" aria-hidden="true" />
      Missing
    </span>
  );
}

function DiscoveredRequirementCard({
  item,
  titleMap,
  expanded,
  onToggleExpand,
}: {
  item: DiscoveredRequirement;
  titleMap: Map<string, string>;
  expanded: boolean;
  onToggleExpand: () => void;
}) {
  return (
    <article className="rounded-md border border-border bg-card text-xs">
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        className="flex w-full flex-col gap-2 p-4 text-left transition-colors hover:bg-surface-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex flex-wrap items-center gap-2">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
          <span className="font-mono text-[11px] text-muted-foreground">{item.id}</span>
          <DiscoveryStatusBadge status={item.status} />
          <span
            className={cn(
              'inline-flex items-center rounded-sm border px-2 py-0.5 text-[11px] font-medium capitalize',
              IMPORTANCE_STYLES[item.importance],
            )}
          >
            {item.importance}
          </span>
          <span className="rounded-sm border border-border bg-surface-subtle px-2 py-0.5 text-[11px] text-muted-foreground">
            {item.category}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {item.requirementType.replaceAll('_', ' ')}
          </span>
          {item.parentRequirementId ? (
            <span className="rounded-sm border border-border bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground">
              Part of {titleMap.get(item.parentRequirementId) ?? item.parentRequirementId}
            </span>
          ) : null}
          <span className="ml-auto text-[11px] font-medium capitalize text-muted-foreground">
            {item.basis}
          </span>
        </div>

        <h3 className="pl-5 text-sm font-semibold text-foreground">{item.title}</h3>
      </button>

      {expanded ? (
        <div className="space-y-2.5 border-t border-border px-4 pb-4 pt-3 pl-9">
          <p className="leading-relaxed text-muted-foreground">{item.description}</p>

          {item.evidence ? (
            <div className="flex items-start gap-1.5 rounded-sm border border-border bg-background px-2.5 py-1.5">
              <Quote
                className={cn(
                  'mt-0.5 h-3 w-3 shrink-0',
                  item.status === 'confirmed'
                    ? 'text-confirmed'
                    : item.status === 'unclear'
                      ? 'text-unclear'
                      : 'text-primary',
                )}
                aria-hidden="true"
              />
              <span className="text-foreground">“{item.evidence.quote}”</span>
            </div>
          ) : (
            <p className="italic text-muted-foreground">
              {item.status === 'inferred'
                ? 'Derived from contextual analysis — not explicitly stated in the original request.'
                : 'No direct quote — not specified in the original request.'}
            </p>
          )}

          <div>
            <span className="font-medium text-foreground">Discovery rationale: </span>
            <span className="text-muted-foreground">{item.reasoning}</span>
          </div>

          {item.associatedAmbiguity ? (
            <div className="rounded-sm border border-unclear-border bg-unclear-bg px-2.5 py-1.5 text-foreground">
              <span className="font-medium text-unclear">Associated ambiguity: </span>
              <span className="text-muted-foreground">{item.associatedAmbiguity}</span>
            </div>
          ) : null}

          {item.clarificationQuestion ? (
            <div className="rounded-sm border border-border bg-surface-subtle px-2.5 py-1.5 text-foreground">
              <span className="font-medium">Clarification question: </span>
              <span className="text-muted-foreground">{item.clarificationQuestion}</span>
            </div>
          ) : null}

          {item.suggestedApproach ? (
            <div className="rounded-sm border border-border bg-surface-subtle px-2.5 py-1.5 text-muted-foreground">
              <span className="font-medium text-foreground">Suggested approach (unconfirmed): </span>
              {item.suggestedApproach}
            </div>
          ) : null}

          {item.dependencies.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
              <span className="font-medium text-foreground">Depends on:</span>
              {item.dependencies.map((depId) => (
                <span
                  key={depId}
                  className="rounded-sm border border-border bg-background px-2 py-0.5 text-muted-foreground"
                >
                  {titleMap.get(depId) ?? depId}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function RequirementDiscoveryPanel({
  discovery,
  isDiscovering,
  discoveryError,
  onRunDiscovery,
}: RequirementDiscoveryPanelProps) {
  const [filter, setFilter] = useState<DiscoveryFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const titleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of discovery?.discoveredRequirements ?? []) {
      map.set(item.id, item.title);
    }
    return map;
  }, [discovery?.discoveredRequirements]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of discovery?.discoveredRequirements ?? []) {
      set.add(item.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [discovery?.discoveredRequirements]);

  const counts = useMemo(() => {
    if (!discovery) {
      return {
        total: 0,
        confirmed: 0,
        unclear: 0,
        inferred: 0,
        missing: 0,
        ambiguities: 0,
        contradictions: 0,
      };
    }
    let confirmed = 0;
    let unclear = 0;
    let inferred = 0;
    let missing = 0;
    for (const item of discovery.discoveredRequirements) {
      if (item.status === 'confirmed') confirmed += 1;
      else if (item.status === 'unclear') unclear += 1;
      else if (item.status === 'inferred') inferred += 1;
      else missing += 1;
    }
    return {
      total: discovery.discoveredRequirements.length,
      confirmed,
      unclear,
      inferred,
      missing,
      ambiguities: discovery.ambiguities?.length ?? discovery.discoverySummary.ambiguities ?? 0,
      contradictions:
        discovery.contradictions?.length ?? discovery.discoverySummary.contradictions ?? 0,
    };
  }, [discovery]);

  const filtered = useMemo(() => {
    if (!discovery) return [];
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return discovery.discoveredRequirements.filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (normalizedQuery) {
        const haystack = `${item.id} ${item.title} ${item.description} ${item.category}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });
  }, [categoryFilter, discovery, filter, searchQuery]);

  function toggleExpanded(id: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section className="space-y-5 border-t border-border pt-6" aria-label="Deep Requirement Analysis">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Deep Requirement Analysis (Stage 2)
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Uses additional AI processing to discover non-obvious requirements, missing decisions,
            ambiguities, contradictions, dependencies, and risks. May take longer than preliminary
            analysis.
          </p>
        </div>

        <Button type="button" onClick={onRunDiscovery} disabled={isDiscovering}>
          {isDiscovering ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Running Deep Analysis…</span>
            </>
          ) : (
            <span>
              {discoveryError
                ? 'Retry Deep Analysis'
                : discovery
                  ? 'Re-run Deep Analysis'
                  : 'Run Deep Analysis'}
            </span>
          )}
        </Button>
      </div>

      {discoveryError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-missing-border bg-missing-bg px-3.5 py-2.5 text-xs text-missing"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {discoveryError} Your preliminary Stage 1 analysis remains available and unchanged.
            </span>
          </div>
          {!isDiscovering ? (
            <Button type="button" variant="outline" size="sm" onClick={onRunDiscovery}>
              Retry Deep Analysis
            </Button>
          ) : null}
        </div>
      ) : null}

      {!discovery ? (
        <Card>
          <CardContent className="p-5 text-xs text-muted-foreground">
            Preliminary analysis (Stage 1) is ready. Click{' '}
            <strong className="text-foreground">Run Deep Analysis</strong> only when you want deeper
            requirement discovery, ambiguity/contradiction detection, and risk/constraint analysis.
            Deep analysis uses additional AI quota and may take longer to finish.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {/* A. Discovery Overview */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {(
              [
                {
                  key: 'all' as const,
                  label: 'Total',
                  count: counts.total,
                  className: 'text-foreground',
                  clickable: true,
                },
                {
                  key: 'confirmed' as const,
                  label: 'Confirmed',
                  count: counts.confirmed,
                  className: 'text-confirmed',
                  clickable: true,
                },
                {
                  key: 'unclear' as const,
                  label: 'Unclear',
                  count: counts.unclear,
                  className: 'text-unclear',
                  clickable: true,
                },
                {
                  key: 'inferred' as const,
                  label: 'Inferred',
                  count: counts.inferred,
                  className: 'text-primary',
                  clickable: true,
                },
                {
                  key: 'missing' as const,
                  label: 'Missing',
                  count: counts.missing,
                  className: 'text-missing',
                  clickable: true,
                },
              ] as const
            ).map((card) => (
              <button
                key={card.key}
                type="button"
                onClick={() => setFilter(card.key)}
                aria-pressed={filter === card.key}
                className={cn(
                  'rounded-md border bg-card p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  filter === card.key ? 'border-primary ring-1 ring-primary' : 'border-border',
                )}
              >
                <p className="text-[11px] font-medium text-muted-foreground">{card.label}</p>
                <p className={cn('mt-1 text-xl font-semibold tabular-nums', card.className)}>
                  {card.count}
                </p>
              </button>
            ))}

            <div className="rounded-md border border-border bg-card p-3">
              <p className="text-[11px] font-medium text-muted-foreground">Ambiguities</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-unclear">
                {counts.ambiguities}
              </p>
            </div>

            <div className="rounded-md border border-border bg-card p-3">
              <p className="text-[11px] font-medium text-muted-foreground">Contradictions</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-missing">
                {counts.contradictions}
              </p>
            </div>
          </div>

          {discovery.discoveryWarnings.length > 0 ? (
            <div className="space-y-1 rounded-md border border-unclear-border bg-unclear-bg px-3.5 py-2.5 text-xs text-foreground">
              <p className="flex items-center gap-1.5 font-semibold text-unclear">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Discovery Grounding Warnings
              </p>
              <ul className="list-disc pl-5 text-muted-foreground">
                {discovery.discoveryWarnings.map((warning, idx) => (
                  <li key={`${warning}-${idx}`}>{warning}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Project Scope Analysis (Stage A) */}
          {discovery.projectScope ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Project Scope Analysis</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 text-xs md:grid-cols-2">
                <div>
                  <p className="font-medium text-foreground">Problem Being Solved</p>
                  <p className="mt-0.5 text-muted-foreground">
                    {discovery.projectScope.problemStatement}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-foreground">Expected Outcome</p>
                  <p className="mt-0.5 text-muted-foreground">
                    {discovery.projectScope.expectedOutcome}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-foreground">Explicitly Included</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                    {discovery.projectScope.explicitlyIncluded.map((entry, idx) => (
                      <li key={`inc-${idx}`}>{entry}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium text-foreground">Not Specified in Original Request</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    These features were not mentioned and require client confirmation before being
                    excluded from the project.
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                    {discovery.projectScope.potentiallyOutOfScope.map((entry, idx) => (
                      <li key={`out-${idx}`}>{entry}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* B. Requirements Explorer */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">Requirements Explorer</h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    aria-label="Search requirements"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search requirements…"
                    className="h-8 w-52 pl-8 text-xs"
                  />
                </div>
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="h-8 rounded-md border border-border bg-card px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="ALL">All categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              {filtered.length === 0 ? (
                <p className="rounded-md border border-dashed border-border bg-card px-4 py-8 text-center text-xs text-muted-foreground">
                  No matching requirements found.
                </p>
              ) : (
                filtered.map((item) => (
                  <DiscoveredRequirementCard
                    key={item.id}
                    item={item}
                    titleMap={titleMap}
                    expanded={expandedIds.has(item.id)}
                    onToggleExpand={() => toggleExpanded(item.id)}
                  />
                ))
              )}
            </div>
          </div>

          {/* C. Missing Information */}
          {discovery.missingInformation && discovery.missingInformation.length > 0 ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Missing Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {discovery.missingInformation.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-1 rounded-sm border border-missing-border bg-missing-bg/60 px-3 py-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{item.topic}</span>
                      <span className="rounded-sm border border-missing-border bg-card px-1.5 py-0.5 text-[10px] font-medium capitalize text-missing">
                        {item.severity} priority
                      </span>
                    </div>
                    <p className="text-muted-foreground">
                      <span className="font-medium text-foreground">Why it matters: </span>
                      {item.whyItMatters}
                    </p>
                    <p className="text-muted-foreground">
                      <span className="font-medium text-foreground">Implementation impact: </span>
                      {item.implementationImpact}
                    </p>
                    <p className="text-foreground">
                      <span className="font-medium">Suggested client question: </span>
                      {item.clarificationQuestion}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {/* D. Ambiguities & Contradictions */}
          {(discovery.ambiguities && discovery.ambiguities.length > 0) ||
          (discovery.contradictions && discovery.contradictions.length > 0) ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {discovery.ambiguities && discovery.ambiguities.length > 0 ? (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold">Detected Ambiguities</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5 text-xs">
                    {discovery.ambiguities.map((item) => (
                      <div
                        key={item.id}
                        className="space-y-1.5 rounded-sm border border-unclear-border bg-unclear-bg px-3 py-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-start gap-1.5 font-medium text-foreground">
                            <Quote
                              className="mt-0.5 h-3 w-3 shrink-0 text-unclear"
                              aria-hidden="true"
                            />
                            “{item.originalStatement}”
                          </span>
                          <span className="rounded-sm border border-unclear-border bg-card px-1.5 py-0.5 text-[10px] font-medium capitalize text-unclear">
                            {item.severity}
                          </span>
                        </div>
                        {!item.statementVerified ? (
                          <p className="text-[11px] italic text-unclear">
                            Note: quote could not be matched verbatim against the original request.
                          </p>
                        ) : null}
                        <p className="text-muted-foreground">{item.problemExplanation}</p>
                        {item.possibleInterpretations.length > 0 ? (
                          <div>
                            <p className="font-medium text-foreground">
                              Possible interpretations (unconfirmed):
                            </p>
                            <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-muted-foreground">
                              {item.possibleInterpretations.map((interp, idx) => (
                                <li key={`${item.id}-interp-${idx}`}>{interp}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        <p className="text-foreground">
                          <span className="font-medium">Clarification question: </span>
                          <span className="text-muted-foreground">{item.clarificationQuestion}</span>
                        </p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ) : null}

              {discovery.contradictions && discovery.contradictions.length > 0 ? (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-semibold">Detected Contradictions</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5 text-xs">
                    {discovery.contradictions.map((item) => (
                      <div
                        key={item.id}
                        className="space-y-1.5 rounded-sm border border-unclear-border bg-unclear-bg px-3 py-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{item.title}</span>
                          <span className="rounded-sm border border-unclear-border bg-card px-1.5 py-0.5 text-[10px] font-medium capitalize text-unclear">
                            {item.severity} severity
                          </span>
                        </div>
                        <p className="text-muted-foreground">{item.description}</p>
                        {item.evidenceQuotes.length > 0 ? (
                          <ul className="space-y-1 pl-1">
                            {item.evidenceQuotes.map((quote, idx) => (
                              <li key={`${item.id}-q-${idx}`} className="flex items-start gap-1.5">
                                <Quote
                                  className="mt-0.5 h-3 w-3 shrink-0 text-unclear"
                                  aria-hidden="true"
                                />
                                <span className="text-foreground">“{quote}”</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        <p className="text-foreground">
                          <span className="font-medium">Resolution needed: </span>
                          <span className="text-muted-foreground">{item.resolutionNeeded}</span>
                        </p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ) : null}
            </div>
          ) : null}

          {/* Decisions & E. Requirement Relationships */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">
                  Important Unresolved Decisions
                </CardTitle>
              </CardHeader>
              <CardContent>
                {discovery.importantDecisions.length === 0 ? (
                  <p className="text-xs italic text-muted-foreground">
                    No unresolved decisions listed.
                  </p>
                ) : (
                  <ul className="list-disc space-y-1.5 pl-4 text-xs text-foreground">
                    {discovery.importantDecisions.map((decision, idx) => (
                      <li key={`${decision}-${idx}`}>{decision}</li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Requirement Relationships</CardTitle>
              </CardHeader>
              <CardContent>
                {discovery.dependencyInsights.length === 0 ? (
                  <p className="text-xs italic text-muted-foreground">
                    No requirement dependencies identified.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {discovery.dependencyInsights.map((insight, idx) => (
                      <li
                        key={`${insight.fromId}-${insight.toId}-${idx}`}
                        className="rounded-sm border border-border bg-background px-2.5 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                          <span>{titleMap.get(insight.fromId) ?? insight.fromId}</span>
                          {insight.relationshipType ? (
                            <span className="rounded-sm border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-primary">
                              {RELATIONSHIP_LABELS[insight.relationshipType]}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">→</span>
                          )}
                          <span>{titleMap.get(insight.toId) ?? insight.toId}</span>
                          {insight.isSuggested ? (
                            <span className="rounded-sm border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              Suggested
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-muted-foreground">{insight.relationship}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {discovery.risksAndConstraints && discovery.risksAndConstraints.length > 0 ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Risks &amp; Constraints</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {discovery.risksAndConstraints.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-1.5 rounded-sm border border-border bg-background px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{item.title}</span>
                      <span className="rounded-sm border border-border bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
                        {item.kind}
                      </span>
                      <span className="rounded-sm border border-border bg-card px-1.5 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
                        {item.severity}
                      </span>
                      <span className="ml-auto text-[10px] font-medium capitalize text-muted-foreground">
                        {item.basis}
                      </span>
                    </div>
                    <p className="text-muted-foreground">{item.description}</p>
                    {item.evidence ? (
                      <div className="flex items-start gap-1.5 text-foreground">
                        <Quote className="mt-0.5 h-3 w-3 shrink-0 text-confirmed" aria-hidden="true" />
                        <span>“{item.evidence.quote}”</span>
                      </div>
                    ) : null}
                    {item.mitigationSuggestion ? (
                      <p className="text-muted-foreground">
                        <span className="font-medium text-foreground">
                          Mitigation (suggested):{' '}
                        </span>
                        {item.mitigationSuggestion}
                      </p>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}
    </section>
  );
}
