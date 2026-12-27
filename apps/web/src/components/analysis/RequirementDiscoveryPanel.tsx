import type {
  DiscoveredRequirement,
  DiscoveryImportance,
  DiscoveryStatus,
  RequirementDiscoveryData,
} from '@briefready/shared-types';
import { AlertCircle, AlertTriangle, CheckCircle2, HelpCircle, Loader2, Quote } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
}: {
  item: DiscoveredRequirement;
  titleMap: Map<string, string>;
}) {
  return (
    <article className="space-y-2.5 rounded-md border border-border bg-card p-4 text-xs">
      <div className="flex flex-wrap items-center gap-2">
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
          {item.requirementType.replace('_', ' ')}
        </span>
        <span className="ml-auto text-[11px] font-medium text-muted-foreground capitalize">
          {item.basis}
        </span>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
        <p className="mt-0.5 leading-relaxed text-muted-foreground">{item.description}</p>
      </div>

      {item.evidence ? (
        <div className="flex items-start gap-1.5 rounded-sm border border-border bg-background px-2.5 py-1.5">
          <Quote
            className={cn(
              'mt-0.5 h-3 w-3 shrink-0',
              item.status === 'confirmed' ? 'text-confirmed' : 'text-unclear',
            )}
            aria-hidden="true"
          />
          <span className="text-foreground">“{item.evidence.quote}”</span>
        </div>
      ) : (
        <p className="italic text-muted-foreground">
          No direct quote — not specified in the original request.
        </p>
      )}

      <div>
        <span className="font-medium text-foreground">Reasoning: </span>
        <span className="text-muted-foreground">{item.reasoning}</span>
      </div>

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

  const titleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of discovery?.discoveredRequirements ?? []) {
      map.set(item.id, item.title);
    }
    return map;
  }, [discovery?.discoveredRequirements]);

  const filtered = useMemo(() => {
    if (!discovery) return [];
    if (filter === 'all') return discovery.discoveredRequirements;
    return discovery.discoveredRequirements.filter((item) => item.status === filter);
  }, [discovery, filter]);

  return (
    <section className="space-y-4 border-t border-border pt-6" aria-label="Requirement Discovery">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Requirement Discovery
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Dynamically identifies confirmed requirements, unclear expectations, missing decisions,
            and dependencies from your Phase 3 project context.
          </p>
        </div>

        <Button type="button" onClick={onRunDiscovery} disabled={isDiscovering}>
          {isDiscovering ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Discovering requirements…</span>
            </>
          ) : (
            <span>{discovery ? 'Re-run Discovery' : 'Discover Requirements'}</span>
          )}
        </Button>
      </div>

      {discoveryError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-missing-border bg-missing-bg px-3.5 py-2.5 text-xs text-missing"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{discoveryError}</span>
        </div>
      ) : null}

      {!discovery ? (
        <Card>
          <CardContent className="p-5 text-xs text-muted-foreground">
            Click <strong className="text-foreground">Discover Requirements</strong> to run the
            Phase 4 Dynamic Requirement Discovery Engine against this project context.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Actual discovered summary counts */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(
              [
                {
                  key: 'all',
                  label: 'Total Discovered',
                  count: discovery.discoverySummary.totalRequirements,
                  className: 'text-foreground',
                },
                {
                  key: 'confirmed',
                  label: 'Confirmed',
                  count: discovery.discoverySummary.confirmed,
                  className: 'text-confirmed',
                },
                {
                  key: 'unclear',
                  label: 'Unclear',
                  count: discovery.discoverySummary.unclear,
                  className: 'text-unclear',
                },
                {
                  key: 'missing',
                  label: 'Missing',
                  count: discovery.discoverySummary.missing,
                  className: 'text-missing',
                },
              ] as const
            ).map((card) => (
              <button
                key={card.key}
                type="button"
                onClick={() => setFilter(card.key)}
                aria-pressed={filter === card.key}
                className={cn(
                  'rounded-md border bg-card p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  filter === card.key ? 'border-primary ring-1 ring-primary' : 'border-border',
                )}
              >
                <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
                <p className={cn('mt-1 text-2xl font-semibold tabular-nums', card.className)}>
                  {card.count}
                </p>
              </button>
            ))}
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
                <CardTitle className="text-sm font-semibold">Dependency Insights</CardTitle>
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
                          <span className="text-muted-foreground">→</span>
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

          <div className="space-y-2.5">
            {filtered.length === 0 ? (
              <p className="rounded-md border border-dashed border-border bg-card px-4 py-8 text-center text-xs text-muted-foreground">
                No {filter === 'all' ? '' : `${filter} `}requirements found.
              </p>
            ) : (
              filtered.map((item) => (
                <DiscoveredRequirementCard key={item.id} item={item} titleMap={titleMap} />
              ))
            )}
          </div>
        </div>
      )}
    </section>
  );
}
