import { AlertCircle, CheckCircle2, HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  ArtifactLabel,
  PriorityLevel,
  RequirementOrigin,
  RequirementStatus,
} from '@/types/domain';

export function StatusBadge({ status }: { status: RequirementStatus }) {
  if (status === 'CONFIRMED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-confirmed-border bg-confirmed-bg px-2 py-0.5 text-xs font-medium text-confirmed">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Confirmed
      </span>
    );
  }

  if (status === 'UNCLEAR') {
    return (
      <span className="inline-flex items-center gap-1 rounded-sm border border-unclear-border bg-unclear-bg px-2 py-0.5 text-xs font-medium text-unclear">
        <HelpCircle className="h-3 w-3" aria-hidden="true" />
        Unclear
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-missing-border bg-missing-bg px-2 py-0.5 text-xs font-medium text-missing">
      <AlertCircle className="h-3 w-3" aria-hidden="true" />
      Missing
    </span>
  );
}

const ORIGIN_META: Record<RequirementOrigin, string> = {
  client_explicit: 'Explicitly requested',
  client_unclear: 'Mentioned vaguely',
  ai_gap_prompt: 'Clarification opportunity',
  ai_recommendation: 'AI recommendation',
};

export function OriginBadge({ origin }: { origin: RequirementOrigin }) {
  const isRecommendation = origin === 'ai_recommendation';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium',
        isRecommendation
          ? 'border-border bg-surface-subtle text-foreground'
          : 'border-border bg-card text-muted-foreground',
      )}
    >
      {ORIGIN_META[origin]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: PriorityLevel }) {
  const styles: Record<PriorityLevel, string> = {
    HIGH: 'border-missing-border bg-missing-bg text-missing',
    MEDIUM: 'border-unclear-border bg-unclear-bg text-unclear',
    LOW: 'border-border bg-surface-subtle text-muted-foreground',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium',
        styles[priority],
      )}
    >
      {priority.charAt(0) + priority.slice(1).toLowerCase()}
    </span>
  );
}

export function ArtifactLabelBadge({ label }: { label: ArtifactLabel }) {
  const meta: Record<ArtifactLabel, { text: string; className: string }> = {
    confirmed: {
      text: 'Confirmed by request',
      className: 'border-confirmed-border bg-confirmed-bg text-confirmed',
    },
    suggested: {
      text: 'Suggested criterion',
      className: 'border-border bg-surface-subtle text-foreground',
    },
    to_be_confirmed: {
      text: 'To be confirmed',
      className: 'border-unclear-border bg-unclear-bg text-unclear',
    },
  };

  const current = meta[label];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium',
        current.className,
      )}
    >
      {current.text}
    </span>
  );
}
