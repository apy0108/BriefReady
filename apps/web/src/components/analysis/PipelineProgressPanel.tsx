import type {
  PipelineJob,
  PipelinePhaseId,
  PipelinePhaseStatus,
} from '@briefready/shared-types';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface PipelineProgressPanelProps {
  job: PipelineJob;
  isPolling: boolean;
  isRecovered?: boolean;
  error: string | null;
  onResume: (fromPhase?: PipelinePhaseId) => void;
  onStartNew?: () => void;
}

const STATUS_BADGE: Record<PipelinePhaseStatus, { label: string; className: string }> = {
  pending: { label: 'Pending', className: 'border-border bg-background text-muted-foreground' },
  running: { label: 'Running', className: 'border-sky-200 bg-sky-50 text-sky-800' },
  completed: { label: 'Completed', className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  needs_review: {
    label: 'Needs User Review',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  retry_scheduled: {
    label: 'Retry Scheduled',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  failed: { label: 'Failed', className: 'border-red-200 bg-red-50 text-red-800' },
};

export function PipelineProgressPanel({
  job,
  isPolling,
  isRecovered = false,
  error,
  onResume,
  onStartNew,
}: PipelineProgressPanelProps) {
  const completedCount = job.phases.filter(
    (p) => p.status === 'completed' || p.status === 'needs_review',
  ).length;
  const totalCount = job.phases.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const failedPhaseState = job.failedPhase
    ? job.phases.find((p) => p.phase === job.failedPhase)
    : undefined;

  return (
    <Card aria-label="Analysis pipeline progress">
      <CardHeader className="flex flex-wrap items-start justify-between gap-3 pb-3 sm:flex-row">
        <div className="space-y-1">
          <CardTitle className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {job.status === 'running' || job.status === 'pending' || isPolling ? (
              <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            ) : job.status === 'completed' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 text-missing" aria-hidden="true" />
            )}
            <span>
              Analysis Pipeline — {completedCount} of {totalCount} phases complete ({progressPct}%)
            </span>
            {isRecovered ? (
              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                Recovered from previous session
              </span>
            ) : null}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Mode: <strong className="text-foreground capitalize">{job.analysisMode}</strong>
            {' · '}Job ID: <code className="font-mono text-[11px]">{job.jobId}</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {job.failedPhase ? (
            <Button
              type="button"
              size="sm"
              onClick={() => onResume(job.failedPhase ?? undefined)}
              disabled={isPolling}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Resume from {failedPhaseState?.label ?? job.failedPhase}</span>
            </Button>
          ) : null}
          {onStartNew ? (
            <Button type="button" variant="outline" size="sm" onClick={onStartNew}>
              Clear / Start New Analysis
            </Button>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full transition-all',
              job.status === 'failed' || job.status === 'partial' ? 'bg-amber-600' : 'bg-primary',
            )}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-md border border-missing-border bg-missing-bg px-3 py-2 text-xs text-missing"
          >
            {error}
          </div>
        ) : null}

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {job.phases.map((phase) => {
            const badge = STATUS_BADGE[phase.status];
            return (
              <div
                key={phase.phase}
                className="rounded-md border border-border bg-background p-2.5 text-xs space-y-1"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-foreground">{phase.label}</span>
                  <span
                    className={cn(
                      'shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium',
                      badge.className,
                    )}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  {phase.status === 'retry_scheduled' ? (
                    <Clock className="h-3 w-3 text-amber-700" aria-hidden="true" />
                  ) : null}
                  <span>
                    Attempt {phase.attempts}/{phase.maxAttempts}
                  </span>
                  {phase.durationMs !== null ? (
                    <span>· {(phase.durationMs / 1000).toFixed(1)}s</span>
                  ) : null}
                </div>
                {phase.errorMessage ? (
                  <p className="text-[10px] leading-snug text-missing">
                    {phase.errorCode ? (
                      <code className="mr-1 rounded border border-red-200 bg-red-50 px-1 py-0.5 font-mono text-[9px] text-red-800">
                        {phase.errorCode}
                      </code>
                    ) : null}
                    {phase.errorMessage}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
