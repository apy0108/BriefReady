import { ChevronDown, ChevronUp, Quote } from 'lucide-react';
import { OriginBadge, PriorityBadge, StatusBadge } from '@/components/common/StatusBadges';
import { cn } from '@/lib/utils';
import type { Requirement } from '@/types/domain';

export interface RequirementCardProps {
  requirement: Requirement;
  expanded: boolean;
  highlighted: boolean;
  requirementTitleMap: Map<string, string>;
  onToggleExpand: () => void;
  onFocusEvidence: () => void;
}

export function RequirementCard({
  requirement,
  expanded,
  highlighted,
  requirementTitleMap,
  onToggleExpand,
  onFocusEvidence,
}: RequirementCardProps) {
  const hasEvidence = requirement.evidence.length > 0;
  const detailId = `req-detail-${requirement.id}`;

  return (
    <article
      className={cn(
        'rounded-md border bg-card transition-colors',
        highlighted ? 'border-primary ring-1 ring-primary' : 'border-border',
      )}
    >
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        aria-controls={detailId}
        className="flex w-full items-start justify-between gap-3 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={requirement.status} />
            <PriorityBadge priority={requirement.priority} />
            <span className="text-xs text-muted-foreground">{requirement.category}</span>
          </div>
          <h3 className="text-sm font-semibold text-foreground">{requirement.title}</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">{requirement.description}</p>
        </div>

        <span className="mt-1 shrink-0 text-muted-foreground">
          {expanded ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
      </button>

      {expanded ? (
        <div
          id={detailId}
          className="space-y-3 border-t border-border bg-background/60 px-4 py-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-muted-foreground">Origin:</span>
            <OriginBadge origin={requirement.origin} />
          </div>

          <div>
            <p className="font-medium text-foreground">Explanation</p>
            <p className="mt-0.5 leading-relaxed text-muted-foreground">
              {requirement.explanation}
            </p>
          </div>

          <div>
            <p className="font-medium text-foreground">Source Evidence</p>
            {hasEvidence ? (
              <div className="mt-1 space-y-1.5">
                {requirement.evidence.map((ev) => (
                  <button
                    key={`${ev.startIndex}-${ev.endIndex}`}
                    type="button"
                    onClick={onFocusEvidence}
                    className={cn(
                      'flex w-full items-start gap-2 rounded-sm border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      requirement.status === 'CONFIRMED'
                        ? 'border-confirmed-border bg-confirmed-bg hover:brightness-98'
                        : 'border-unclear-border bg-unclear-bg hover:brightness-98',
                    )}
                  >
                    <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="text-foreground">“{ev.sourceQuote}”</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-0.5 italic text-muted-foreground">
                No source quotation — this item was not mentioned in the client request.
              </p>
            )}
          </div>

          {requirement.dependencies.length > 0 ? (
            <div>
              <p className="font-medium text-foreground">Related Dependencies</p>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {requirement.dependencies.map((depId) => (
                  <li
                    key={depId}
                    className="rounded-sm border border-border bg-card px-2 py-0.5 text-muted-foreground"
                  >
                    {requirementTitleMap.get(depId) ?? depId}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
