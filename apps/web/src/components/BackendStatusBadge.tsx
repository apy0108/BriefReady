import { CheckCircle2, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { HealthCheckResult } from '@/types/api';

export interface BackendStatusBadgeProps {
  health: HealthCheckResult;
  onRetry: () => void;
}

export function BackendStatusBadge({ health, onRetry }: BackendStatusBadgeProps) {
  if (health.status === 'checking') {
    return (
      <Badge variant="neutral" aria-live="polite">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        <span>Checking</span>
      </Badge>
    );
  }

  if (health.status === 'connected') {
    return (
      <div className="flex items-center gap-2">
        <Badge variant="success" aria-live="polite" title={health.message}>
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Connected</span>
        </Badge>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Badge variant="danger" aria-live="polite" title={health.message}>
        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Disconnected</span>
      </Badge>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onRetry}
        aria-label="Retry backend health check"
        className="h-7 px-2 text-muted-foreground"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}
