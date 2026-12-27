import { type ReactNode, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { Requirement } from '@/types/domain';

interface HighlightSpan {
  startIndex: number;
  endIndex: number;
  requirementId: string;
  status: 'CONFIRMED' | 'UNCLEAR';
}

export interface OriginalRequestViewerProps {
  originalRequest: string;
  requirements: Requirement[];
  activeRequirementId: string | null;
  onSelectRequirement: (requirementId: string) => void;
}

/**
 * Renders the client's original request verbatim with verified inline highlights
 * strictly for CONFIRMED (green) and UNCLEAR (amber) evidence spans.
 * MISSING requirements never produce highlights.
 */
export function OriginalRequestViewer({
  originalRequest,
  requirements,
  activeRequirementId,
  onSelectRequirement,
}: OriginalRequestViewerProps) {
  const spans = useMemo<HighlightSpan[]>(() => {
    const collected: HighlightSpan[] = [];

    for (const req of requirements) {
      if (req.status === 'MISSING') continue;
      for (const ev of req.evidence) {
        if (
          ev.startIndex >= 0 &&
          ev.endIndex > ev.startIndex &&
          ev.endIndex <= originalRequest.length &&
          originalRequest.slice(ev.startIndex, ev.endIndex) === ev.sourceQuote
        ) {
          collected.push({
            startIndex: ev.startIndex,
            endIndex: ev.endIndex,
            requirementId: req.id,
            status: req.status,
          });
        }
      }
    }

    collected.sort((a, b) => a.startIndex - b.startIndex || a.endIndex - b.endIndex);

    // Filter out overlapping spans deterministically to preserve exact source rendering.
    const nonOverlapping: HighlightSpan[] = [];
    let cursor = 0;
    for (const span of collected) {
      if (span.startIndex >= cursor) {
        nonOverlapping.push(span);
        cursor = span.endIndex;
      }
    }

    return nonOverlapping;
  }, [originalRequest, requirements]);

  const segments = useMemo<ReactNode[]>(() => {
    if (spans.length === 0) {
      return [originalRequest];
    }

    const output: ReactNode[] = [];
    let cursor = 0;

    for (const span of spans) {
      if (span.startIndex > cursor) {
        output.push(
          <span key={`text-${cursor}`}>{originalRequest.slice(cursor, span.startIndex)}</span>,
        );
      }

      const isActive = activeRequirementId === span.requirementId;
      const isConfirmed = span.status === 'CONFIRMED';

      output.push(
        <mark
          key={`mark-${span.requirementId}-${span.startIndex}`}
          role="button"
          tabIndex={0}
          onClick={() => onSelectRequirement(span.requirementId)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSelectRequirement(span.requirementId);
            }
          }}
          title={`${isConfirmed ? 'Confirmed' : 'Unclear'} evidence — click to inspect`}
          className={cn(
            'cursor-pointer rounded-sm border px-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            isConfirmed
              ? 'border-confirmed-border bg-confirmed-bg text-foreground'
              : 'border-unclear-border bg-unclear-bg text-foreground',
            isActive && 'ring-2 ring-primary ring-offset-1',
          )}
        >
          {originalRequest.slice(span.startIndex, span.endIndex)}
        </mark>,
      );

      cursor = span.endIndex;
    }

    if (cursor < originalRequest.length) {
      output.push(<span key={`text-${cursor}`}>{originalRequest.slice(cursor)}</span>);
    }

    return output;
  }, [activeRequirementId, onSelectRequirement, originalRequest, spans]);

  return (
    <Card className="lg:sticky lg:top-28">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold">Original Client Request</CardTitle>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-confirmed-border bg-confirmed-bg" />
              Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-unclear-border bg-unclear-bg" />
              Unclear
            </span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div
          data-testid="original-request-text"
          className="whitespace-pre-wrap rounded-md border border-border bg-background p-4 text-sm leading-relaxed text-foreground"
        >
          {segments}
        </div>
        <p className="text-xs text-muted-foreground">
          {spans.length > 0
            ? 'Click any highlighted phrase to jump to its requirement card. Missing requirements have no highlights.'
            : 'No verified inline highlights are present for this request. Original wording is shown unchanged.'}
        </p>
      </CardContent>
    </Card>
  );
}
