import { CheckCircle2, HelpCircle, Sparkles } from 'lucide-react';
import type { ContextBasis } from '@briefready/shared-types';

export function ContextBasisBadge({ basis }: { basis: ContextBasis }) {
  if (basis === 'explicit') {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-confirmed-border bg-confirmed-bg px-2 py-0.5 text-[11px] font-medium text-confirmed">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Explicit
      </span>
    );
  }

  if (basis === 'inferred') {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-unclear-border bg-unclear-bg px-2 py-0.5 text-[11px] font-medium text-unclear">
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        Inferred
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
      <HelpCircle className="h-3 w-3" aria-hidden="true" />
      Unknown
    </span>
  );
}
