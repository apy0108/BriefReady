import { FileText, RotateCcw } from 'lucide-react';
import { BriefSectionCard } from '@/components/brief/BriefSectionCard';
import { CopyButton } from '@/components/common/CopyButton';
import { DemoBanner } from '@/components/common/DemoBanner';
import { EmptyState } from '@/components/common/EmptyState';
import { Button } from '@/components/ui/button';
import { useClipboard } from '@/hooks/useClipboard';
import { BRIEF_SECTION_ORDER, formatBriefSectionText, formatFullBriefText } from '@/lib/formatters';
import type {
  BriefSectionKey,
  ProjectAnalysis,
  ProjectBrief,
  WorkspaceSection,
} from '@/types/domain';

export interface BriefPageProps {
  analysis: ProjectAnalysis | null;
  brief: ProjectBrief | null;
  onUpdateSection: (key: BriefSectionKey, content: string) => void;
  onResetBrief: () => void;
  onNavigate: (section: WorkspaceSection) => void;
}

export function BriefPage({
  analysis,
  brief,
  onUpdateSection,
  onResetBrief,
  onNavigate,
}: BriefPageProps) {
  const { copy, isCopied, error: copyError } = useClipboard();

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
