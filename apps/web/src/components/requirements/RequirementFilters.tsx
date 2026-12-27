import { cn } from '@/lib/utils';
import type { FilterValue } from '@/components/analysis/RequirementSummaryStrip';

export interface RequirementFiltersProps {
  activeFilter: FilterValue;
  counts: { total: number; confirmed: number; unclear: number; missing: number };
  onChange: (filter: FilterValue) => void;
}

export function RequirementFilters({ activeFilter, counts, onChange }: RequirementFiltersProps) {
  const options: Array<{ value: FilterValue; label: string; count: number }> = [
    { value: 'ALL', label: 'All', count: counts.total },
    { value: 'CONFIRMED', label: 'Confirmed', count: counts.confirmed },
    { value: 'UNCLEAR', label: 'Unclear', count: counts.unclear },
    { value: 'MISSING', label: 'Missing', count: counts.missing },
  ];

  return (
    <div
      role="tablist"
      aria-label="Filter requirements by status"
      className="flex flex-wrap items-center gap-1.5"
    >
      {options.map((option) => {
        const selected = activeFilter === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              selected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-foreground hover:bg-surface-subtle',
            )}
          >
            <span>{option.label}</span>
            <span
              className={cn(
                'tabular-nums',
                selected ? 'text-primary-foreground/85' : 'text-muted-foreground',
              )}
            >
              {option.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
