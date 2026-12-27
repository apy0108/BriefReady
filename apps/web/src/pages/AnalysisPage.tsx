import type { RequirementDiscoveryData } from '@briefready/shared-types';
import { ArrowRight, FileSearch } from 'lucide-react';
import { useMemo, useState } from 'react';
import { KeyInsightsPanel } from '@/components/analysis/KeyInsightsPanel';
import { OriginalRequestViewer } from '@/components/analysis/OriginalRequestViewer';
import { ProjectContextPanel } from '@/components/analysis/ProjectContextPanel';
import { ProjectOverviewCard } from '@/components/analysis/ProjectOverviewCard';
import { RequirementDiscoveryPanel } from '@/components/analysis/RequirementDiscoveryPanel';
import {
  type FilterValue,
  RequirementSummaryStrip,
} from '@/components/analysis/RequirementSummaryStrip';
import { DemoBanner } from '@/components/common/DemoBanner';
import { EmptyState } from '@/components/common/EmptyState';
import { RequirementCard } from '@/components/requirements/RequirementCard';
import { RequirementFilters } from '@/components/requirements/RequirementFilters';
import { Button } from '@/components/ui/button';
import type { LiveContextState } from '@/hooks/useWorkspace';
import { summarizeRequirements } from '@/lib/formatters';
import type { ProjectAnalysis, WorkspaceSection } from '@/types/domain';

export interface AnalysisPageProps {
  liveContext: LiveContextState | null;
  liveDiscovery: RequirementDiscoveryData | null;
  isDiscovering: boolean;
  discoveryError: string | null;
  onRunDiscovery: () => void;
  analysis: ProjectAnalysis | null;
  onNavigate: (section: WorkspaceSection) => void;
}

export function AnalysisPage({
  liveContext,
  liveDiscovery,
  isDiscovering,
  discoveryError,
  onRunDiscovery,
  analysis,
  onNavigate,
}: AnalysisPageProps) {
  const [filter, setFilter] = useState<FilterValue>('ALL');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [activeRequirementId, setActiveRequirementId] = useState<string | null>(null);

  const counts = useMemo(
    () => summarizeRequirements(analysis?.requirements ?? []),
    [analysis?.requirements],
  );

  const requirementTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const req of analysis?.requirements ?? []) {
      map.set(req.id, req.title);
    }
    return map;
  }, [analysis?.requirements]);

  const filteredRequirements = useMemo(() => {
    if (!analysis) return [];
    if (filter === 'ALL') return analysis.requirements;
    return analysis.requirements.filter((req) => req.status === filter);
  }, [analysis, filter]);

  // Phase 3 live Gemini context view + Phase 4 dynamic requirement discovery
  if (liveContext) {
    return (
      <div className="space-y-8">
        <ProjectContextPanel
          originalRequest={liveContext.originalRequest}
          projectContext={liveContext.data.projectContext}
          meta={liveContext.data.meta}
        />
        <RequirementDiscoveryPanel
          discovery={liveDiscovery}
          isDiscovering={isDiscovering}
          discoveryError={discoveryError}
          onRunDiscovery={onRunDiscovery}
        />
      </div>
    );
  }

  if (!analysis) {
    return (
      <EmptyState
        icon={<FileSearch className="h-8 w-8" aria-hidden="true" />}
        title="No analysis yet"
        description="Submit a client project request first to generate live project context via Gemini."
        actionLabel="Go to Analyze Request"
        onAction={() => onNavigate('analyze')}
      />
    );
  }

  function handleToggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    setActiveRequirementId(id);
  }

  function handleSelectFromHighlight(id: string) {
    setFilter('ALL');
    setActiveRequirementId(id);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <DemoBanner />

      <ProjectOverviewCard context={analysis.projectContext} analysisMode={analysis.analysisMode} />

      <RequirementSummaryStrip
        total={counts.total}
        confirmed={counts.confirmed}
        unclear={counts.unclear}
        missing={counts.missing}
        activeFilter={filter}
        onSelectFilter={setFilter}
      />

      <KeyInsightsPanel insights={analysis.insights} />

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <section className="lg:col-span-5" aria-label="Original client request">
          <OriginalRequestViewer
            originalRequest={analysis.originalRequest}
            requirements={analysis.requirements}
            activeRequirementId={activeRequirementId}
            onSelectRequirement={handleSelectFromHighlight}
          />
        </section>

        <section className="space-y-4 lg:col-span-7" aria-label="Requirement analysis">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-foreground">Requirement Analysis</h2>
            <RequirementFilters activeFilter={filter} counts={counts} onChange={setFilter} />
          </div>

          {filteredRequirements.length === 0 ? (
            <EmptyState
              title={`No ${filter.toLowerCase()} requirements`}
              description="Try switching to another filter to review the rest of the project requirements."
              actionLabel="Show all requirements"
              onAction={() => setFilter('ALL')}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredRequirements.map((req) => (
                <RequirementCard
                  key={req.id}
                  requirement={req}
                  expanded={expandedIds.has(req.id)}
                  highlighted={activeRequirementId === req.id}
                  requirementTitleMap={requirementTitleMap}
                  onToggleExpand={() => handleToggleExpand(req.id)}
                  onFocusEvidence={() => setActiveRequirementId(req.id)}
                />
              ))}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => onNavigate('questions')}>
              Review Client Questions
            </Button>
            <Button type="button" onClick={() => onNavigate('brief')}>
              <span>Open Project Brief</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
