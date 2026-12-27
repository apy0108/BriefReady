import { Card, CardContent } from '@/components/ui/card';
import type { AnalysisMode, ProjectContext } from '@/types/domain';

export interface ProjectOverviewCardProps {
  context: ProjectContext;
  analysisMode: AnalysisMode;
}

export function ProjectOverviewCard({ context, analysisMode }: ProjectOverviewCardProps) {
  const modeLabel = analysisMode === 'deep' ? 'Deep Analysis' : 'Essential Analysis';

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Project Overview
            </p>
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {context.title}
            </h1>
            <p className="max-w-3xl text-sm text-muted-foreground">{context.objective}</p>
          </div>

          <span className="rounded-sm border border-border bg-surface-subtle px-2.5 py-1 text-xs font-medium text-primary">
            {modeLabel}
          </span>
        </div>

        <dl className="mt-4 grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Project Type</dt>
            <dd className="mt-0.5 font-medium text-foreground">{context.projectType}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Business Domain</dt>
            <dd className="mt-0.5 font-medium text-foreground">{context.businessDomain}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">Analysis Scope</dt>
            <dd className="mt-0.5 font-medium text-foreground">{modeLabel}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
