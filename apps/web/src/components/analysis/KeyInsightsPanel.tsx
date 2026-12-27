import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { InsightItem } from '@/types/domain';

const KIND_LABELS: Record<InsightItem['kind'], string> = {
  explicit: 'Explicit',
  ambiguous: 'Ambiguous',
  missing: 'Missing',
  priority: 'Key Priority',
};

export interface KeyInsightsPanelProps {
  insights: InsightItem[];
}

export function KeyInsightsPanel({ insights }: KeyInsightsPanelProps) {
  if (insights.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold">Key Insights</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {insights.map((item) => (
            <li
              key={item.id}
              className="rounded-md border border-border bg-background px-3 py-2.5 text-sm"
            >
              <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                {KIND_LABELS[item.kind]}
              </span>
              <p className="mt-0.5 text-xs leading-relaxed text-foreground">{item.summary}</p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
