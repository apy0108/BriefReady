import { FileCheck2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { BackendStatusBadge } from '@/components/BackendStatusBadge';
import type { HealthCheckResult } from '@/types/api';

export interface AppLayoutProps {
  health: HealthCheckResult;
  onRetryHealth: () => void;
  children: ReactNode;
}

export function AppLayout({ health, onRetryHealth, children }: AppLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <span className="text-base font-semibold tracking-tight">BriefReady</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-muted-foreground sm:inline">API Status</span>
            <BackendStatusBadge health={health} onRetry={onRetryHealth} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">{children}</main>

      <footer className="border-t bg-card py-4">
        <div className="mx-auto max-w-4xl px-4 text-xs text-muted-foreground sm:px-6">
          BriefReady — Phase 1 Infrastructure Shell
        </div>
      </footer>
    </div>
  );
}
