import { FileCheck2, HelpCircle, Menu, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { BackendStatusBadge } from '@/components/BackendStatusBadge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { HealthCheckResult } from '@/types/api';
import type { WorkspaceSection } from '@/types/domain';
import { HowItWorksDialog } from './HowItWorksDialog';

interface NavItem {
  id: WorkspaceSection;
  label: string;
  requiresAnalysis?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'analyze', label: 'Analyze Request' },
  { id: 'analysis', label: 'Project Analysis', requiresAnalysis: true },
  { id: 'brief', label: 'Project Brief', requiresAnalysis: true },
  { id: 'deliverables', label: 'Deliverables', requiresAnalysis: true },
  { id: 'questions', label: 'Client Questions', requiresAnalysis: true },
  { id: 'dod', label: 'Definition of Done', requiresAnalysis: true },
];

export interface AppLayoutProps {
  activeSection: WorkspaceSection;
  hasAnalysis: boolean;
  modeBadge: 'live' | 'demo';
  onSelectSection: (section: WorkspaceSection) => void;
  health: HealthCheckResult;
  onRetryHealth: () => void;
  children: ReactNode;
}

export function AppLayout({
  activeSection,
  hasAnalysis,
  modeBadge,
  onSelectSection,
  health,
  onRetryHealth,
  children,
}: AppLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);

  function handleNavigate(section: WorkspaceSection) {
    onSelectSection(section);
    setMobileMenuOpen(false);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleNavigate('analyze')}
              className="flex items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-primary text-primary-foreground">
                <FileCheck2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-base font-semibold tracking-tight text-foreground">
                BriefReady
              </span>
            </button>

            {modeBadge === 'live' ? (
              <span className="hidden rounded-sm border border-confirmed-border bg-confirmed-bg px-2 py-0.5 text-[11px] font-medium text-confirmed sm:inline">
                Live AI Context
              </span>
            ) : (
              <span className="hidden rounded-sm border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline">
                Demo Mode
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setHowItWorksOpen(true)}
              className="hidden text-muted-foreground md:inline-flex"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
              <span>How It Works</span>
            </Button>

            <div className="hidden items-center gap-2 border-l border-border pl-3 sm:flex">
              <span className="text-xs text-muted-foreground">API</span>
              <BackendStatusBadge health={health} onRetry={onRetryHealth} />
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className="h-9 w-9 p-0 lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>

        {/* Primary workflow navigation (desktop) */}
        <nav
          aria-label="Workspace sections"
          className="hidden border-t border-border bg-card lg:block"
        >
          <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 sm:px-6">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              const isMuted = Boolean(item.requiresAnalysis && !hasAnalysis);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    isActive
                      ? 'text-primary'
                      : isMuted
                        ? 'text-muted-foreground/70 hover:text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item.label}
                  {isActive ? (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen ? (
          <nav
            aria-label="Mobile workspace sections"
            className="border-t border-border bg-card px-4 py-3 lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'rounded-sm px-3 py-2 text-left text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-foreground hover:bg-surface-subtle',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setHowItWorksOpen(true);
                }}
                className="mt-1 flex items-center gap-2 rounded-sm px-3 py-2 text-left text-sm font-medium text-muted-foreground hover:bg-surface-subtle hover:text-foreground"
              >
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
                <span>How It Works</span>
              </button>

              <div className="mt-2 flex items-center justify-between border-t border-border pt-3 sm:hidden">
                <span className="text-xs text-muted-foreground">Backend API</span>
                <BackendStatusBadge health={health} onRetry={onRetryHealth} />
              </div>
            </div>
          </nav>
        ) : null}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>

      <footer className="border-t border-border bg-card py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-muted-foreground sm:px-6">
          <span>BriefReady — Evidence-backed requirement scoping</span>
          <span>
            {modeBadge === 'live'
              ? 'Phase 3 — Live Gemini Project Context Engine'
              : 'Phase 2 Demo Preview (Mock Fixtures)'}
          </span>
        </div>
      </footer>

      <HowItWorksDialog open={howItWorksOpen} onClose={() => setHowItWorksOpen(false)} />
    </div>
  );
}
