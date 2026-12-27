import { cn } from '@/lib/utils';
import type { RequirementStatus } from '@/types/domain';

export type FilterValue = 'ALL' | RequirementStatus;

export interface RequirementSummaryStripProps {
  total: number;
  confirmed: number;
  unclear: number;
  missing: number;
  activeFilter: FilterValue;
  onSelectFilter: (filter: FilterValue) => void;
}

export function RequirementSummaryStrip({
  total,
  confirmed,
  unclear,
  missing,
  activeFilter,
  onSelectFilter,
}: RequirementSummaryStripProps) {
  const cards: Array<{
    filter: FilterValue;
    label: string;
    count: number;
    hint: string;
    accentClass: string;
    countClass: string;
  }> = [
    {
      filter: 'ALL',
      label: 'Total Requirements',
      count: total,
      hint: 'All discovered items',
      accentClass: 'border-border',
      countClass: 'text-foreground',
    },
    {
      filter: 'CONFIRMED',
      label: 'Confirmed',
      count: confirmed,
      hint: 'Explicitly evidenced',
      accentClass: 'border-confirmed-border',
      countClass: 'text-confirmed',
    },
    {
      filter: 'UNCLEAR',
      label: 'Unclear',
      count: unclear,
      hint: 'Needs clearer definition',
      accentClass: 'border-unclear-border',
      countClass: 'text-unclear',
    },
    {
      filter: 'MISSING',
      label: 'Missing',
      count: missing,
      hint: 'Clarification opportunities',
      accentClass: 'border-missing-border',
      countClass: 'text-missing',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((item) => {
        const isActive = activeFilter === item.filter;
        return (
          <button
            key={item.filter}
            type="button"
            onClick={() => onSelectFilter(item.filter)}
            aria-pressed={isActive}
            className={cn(
              'rounded-md border bg-card p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isActive
                ? 'border-primary ring-1 ring-primary'
                : `${item.accentClass} hover:bg-background`,
            )}
          >
            <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
            <p className={cn('mt-1 text-2xl font-semibold tabular-nums', item.countClass)}>
              {item.count}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">{item.hint}</p>
          </button>
        );
      })}
    </div>
  );
}
