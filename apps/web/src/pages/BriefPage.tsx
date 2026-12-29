import type {
  BriefApprovalStatus,
  BriefSectionEdit,
  RequirementDiscoveryData,
  RequirementPrioritisationReport,
  RequirementRefinementReport,
  StructuredProjectBrief,
  VerificationAuditReport,
} from '@briefready/shared-types';
import { FileText, RotateCcw } from 'lucide-react';
import { BriefSectionCard } from '@/components/brief/BriefSectionCard';
import { ProjectBriefPanel } from '@/components/brief/ProjectBriefPanel';
import { CopyButton } from '@/components/common/CopyButton';
import { DemoBanner } from '@/components/common/DemoBanner';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';
import { useClipboard } from '@/hooks/useClipboard';
import type { LiveContextState } from '@/hooks/useWorkspace';
import { BRIEF_SECTION_ORDER, formatBriefSectionText, formatFullBriefText } from '@/lib/formatters';
import type {
  BriefSectionKey,
  ProjectAnalysis,
  ProjectBrief,
  WorkspaceSection,
} from '@/types/domain';

export interface BriefPageProps {
  liveContext?: LiveContextState | null;
  liveDiscovery?: RequirementDiscoveryData | null;
  verificationReport?: VerificationAuditReport | null;
  refinementReport?: RequirementRefinementReport | null;
  prioritisationReport?: RequirementPrioritisationReport | null;
  briefReport?: StructuredProjectBrief | null;
  briefOrigin?: 'pipeline' | 'manual' | null;
  hasActivePipelineJob?: boolean;
  isGeneratingBrief?: boolean;
  briefError?: string | null;
  briefEdits?: Record<string, BriefSectionEdit>;
  removedBriefSections?: Record<string, boolean>;
  briefApprovalStatus?: BriefApprovalStatus;
  onGenerateBrief?: () => void;
  onUpdateBriefSectionEdit?: (
    sectionKey: string,
    patch: Partial<Omit<BriefSectionEdit, 'updatedAt'>>,
  ) => void;
  onRestoreBriefSection?: (sectionKey: string) => void;
  onToggleRemoveBriefSection?: (sectionKey: string) => void;
  onSetBriefApprovalStatus?: (status: BriefApprovalStatus) => void;
  analysis: ProjectAnalysis | null;
  brief: ProjectBrief | null;
  onUpdateSection: (key: BriefSectionKey, content: string) => void;
  onResetBrief: () => void;
  onNavigate: (section: WorkspaceSection) => void;
}

export function BriefPage({
  liveContext,
  liveDiscovery,
  verificationReport,
  refinementReport,
  prioritisationReport,
  briefReport,
  briefOrigin = null,
  hasActivePipelineJob = false,
  isGeneratingBrief = false,
  briefError = null,
  briefEdits = {},
  removedBriefSections = {},
  briefApprovalStatus = 'draft',
  onGenerateBrief,
  onUpdateBriefSectionEdit,
  onRestoreBriefSection,
  onToggleRemoveBriefSection,
  onSetBriefApprovalStatus,
  analysis,
  brief,
  onUpdateSection,
  onResetBrief,
  onNavigate,
}: BriefPageProps) {
  const { copy, isCopied, error: copyError } = useClipboard();

  if (liveContext) {
    const missingPrerequisites: string[] = [];
    if (!liveDiscovery) missingPrerequisites.push('Phase 4 — Dynamic Requirement Discovery');
    if (!verificationReport) missingPrerequisites.push('Phase 5 — Evidence Verification');
    if (!refinementReport) missingPrerequisites.push('Phase 6 — Requirement Refinement');
    if (!prioritisationReport) {
      missingPrerequisites.push('Phase 7 — Prioritisation & Dependency Analysis');
    }

    return (
      <ProjectBriefPanel
        canGenerate={missingPrerequisites.length === 0}
        missingPrerequisites={missingPrerequisites}
        briefReport={briefReport ?? null}
        resultOrigin={briefOrigin}
        hasActivePipelineJob={hasActivePipelineJob}
        isGenerating={isGeneratingBrief}
        briefError={briefError}
        briefEdits={briefEdits}
        removedBriefSections={removedBriefSections}
        briefApprovalStatus={briefApprovalStatus}
        onGenerate={() => onGenerateBrief?.()}
        onUpdateSectionEdit={(key, patch) => onUpdateBriefSectionEdit?.(key, patch)}
        onRestoreSection={(key) => onRestoreBriefSection?.(key)}
        onToggleRemoveSection={(key) => onToggleRemoveBriefSection?.(key)}
        onSetApprovalStatus={(status) => onSetBriefApprovalStatus?.(status)}
        onNavigateToAnalysis={() => onNavigate('analysis')}
      />
    );
  }

  if (!analysis || !brief) {
    return (
      <EmptyState
        icon={<FileText className="h-8 w-8" aria-hidden="true" />}
        title="No project brief yet"
        description="Analyze a client request first to generate an editable project brief."
        actionLabel="Go to Analyze Request"
        onAction={() => onNavigate('analyze')}
      />
    );
  }

  const hasEdits = BRIEF_SECTION_ORDER.some((key) => Boolean(brief[key].isEdited));

  function handleResetClick() {
    if (window.confirm('Reset all brief sections back to the generated draft?')) {
      onResetBrief();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            Project Brief
          </h1>
          <p className="text-sm text-muted-foreground">
            Editable draft for <strong>{analysis.projectContext.title}</strong>. Changes are saved
            locally in this browser session only.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasEdits ? (
            <Button type="button" variant="outline" size="sm" onClick={handleResetClick}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset draft</span>
            </Button>
          ) : null}
          <CopyButton
            label="Copy Entire Brief"
            copiedLabel="Brief Copied"
            variant="default"
            copied={isCopied('full-brief')}
            onCopy={() => void copy(formatFullBriefText(analysis, brief), 'full-brief')}
          />
        </div>
      </div>

      {copyError ? (
        <p role="alert" className="text-xs font-medium text-missing">
          {copyError}
        </p>
      ) : null}

      <DemoBanner />

      <div className="space-y-4">
        {BRIEF_SECTION_ORDER.map((key) => {
          const section = brief[key];
          return (
            <BriefSectionCard
              key={section.key}
              section={section}
              copied={isCopied(`section-${section.key}`)}
              onCopy={() => void copy(formatBriefSectionText(section), `section-${section.key}`)}
              onSave={(content) => onUpdateSection(section.key, content)}
            />
          );
        })}
      </div>
    </div>
  );
}
