import type {
  BriefApprovalStatus,
  BriefRequirementEntry,
  BriefSectionEdit,
  StructuredProjectBrief,
} from '@briefready/shared-types';
import { AlertTriangle, Check, Edit3, EyeOff, FileText, Loader2, RotateCcw } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { CopyButton } from '@/components/common/CopyButton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { useClipboard } from '@/hooks/useClipboard';

export interface ProjectBriefPanelProps {
  canGenerate: boolean;
  missingPrerequisites: string[];
  briefReport: StructuredProjectBrief | null;
  resultOrigin?: 'pipeline' | 'manual' | null;
  hasActivePipelineJob?: boolean;
  isGenerating: boolean;
  briefError: string | null;
  briefEdits: Record<string, BriefSectionEdit>;
  removedBriefSections: Record<string, boolean>;
  briefApprovalStatus: BriefApprovalStatus;
  onGenerate: () => void;
  onUpdateSectionEdit: (
    sectionKey: string,
    patch: Partial<Omit<BriefSectionEdit, 'updatedAt'>>,
  ) => void;
  onRestoreSection: (sectionKey: string) => void;
  onToggleRemoveSection: (sectionKey: string) => void;
  onSetApprovalStatus: (status: BriefApprovalStatus) => void;
  onNavigateToAnalysis: () => void;
}

const APPROVAL_OPTIONS: Array<{ value: BriefApprovalStatus; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'needs_review', label: 'Needs Review' },
  { value: 'partially_approved', label: 'Partially Approved' },
  { value: 'approved', label: 'Approved' },
];

const APPROVAL_BADGE_STYLES: Record<BriefApprovalStatus, string> = {
  draft: 'border-border bg-muted text-muted-foreground',
  needs_review: 'border-amber-200 bg-amber-50 text-amber-800',
  partially_approved: 'border-sky-200 bg-sky-50 text-sky-800',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  stale: 'border-red-200 bg-red-50 text-red-800',
};

function formatStatusLabel(value: string): string {
  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function buildCopyText(
  brief: StructuredProjectBrief,
  edits: Record<string, BriefSectionEdit>,
  removed: Record<string, boolean>,
): string {
  const lines: string[] = [
    `# ${brief.overview.projectName}`,
    `Brief ID: ${brief.briefId} | Type: ${brief.overview.projectType} | Domain: ${brief.overview.domain}`,
    '',
  ];

  const pushSection = (key: string, defaultTitle: string, body: string) => {
    if (removed[key]) return;
    const edit = edits[key];
    lines.push(`## ${edit?.title ?? defaultTitle}`);
    lines.push(edit?.content ?? body);
    if (edit?.note) {
      lines.push(`> Review note: ${edit.note}`);
    }
    lines.push('');
  };

  pushSection(
    'overview',
    '1. Project Overview',
    `${brief.overview.description}\nPrimary Objective: ${brief.overview.primaryObjective}`,
  );
  pushSection(
    'executive_summary',
    '2. Executive Summary',
    `${brief.executiveSummary.narrative}\nKey Capabilities: ${brief.executiveSummary.keyCapabilities.join('; ') || 'None specified'}\nUnresolved Decisions: ${brief.executiveSummary.importantUnresolvedDecisions.join('; ') || 'None'}`,
  );
  pushSection(
    'business_objectives',
    '3. Business Objectives',
    brief.businessObjectives
      .map((obj) => `- ${obj.id} ${obj.title}: ${obj.description} (Value: ${obj.businessValue})`)
      .join('\n') || 'None documented.',
  );
  pushSection(
    'scope',
    '4. Scope Summary',
    [
      `In Scope: ${brief.scope.inScope.map((i) => i.text).join('; ') || 'None confirmed'}`,
      `Explicitly Out of Scope: ${brief.scope.outOfScope.map((i) => i.text).join('; ') || 'None stated'}`,
      `Not Yet Decided: ${brief.scope.notYetDecided.map((i) => i.text).join('; ') || 'None'}`,
    ].join('\n'),
  );
  pushSection(
    'functional_requirements',
    '5. Functional Requirements',
    brief.functionalRequirements
      .map(
        (r) =>
          `- ${r.requirementId} [${r.priority.toUpperCase()} / ${formatStatusLabel(r.moscow)}] ${r.title}: ${r.description} (Classification: ${r.evidenceClassification}, Verification: ${r.verificationStatus})`,
      )
      .join('\n') || 'None.',
  );
  pushSection(
    'non_functional_requirements',
    '6. Non-Functional Requirements',
    brief.nonFunctionalRequirements
      .map(
        (r) =>
          `- ${r.requirementId} [${r.priority.toUpperCase()} / ${formatStatusLabel(r.moscow)}] ${r.title}: ${r.description} (Classification: ${r.evidenceClassification}, Verification: ${r.verificationStatus})`,
      )
      .join('\n') || 'None.',
  );
  pushSection(
    'users_and_stakeholders',
    '7. Users & Stakeholders',
    brief.usersAndStakeholders
      .map((u) => `- ${u.name} (${formatStatusLabel(u.roleType)}, ${u.basis}): ${u.responsibilities}`)
      .join('\n') || 'None.',
  );
  pushSection(
    'user_workflows',
    '8. User Workflows',
    brief.userWorkflows
      .map((w) => `- ${w.name} (${w.actor}): ${w.purpose}`)
      .join('\n') || 'None.',
  );
  pushSection(
    'technical_considerations',
    '9. Technical Considerations',
    brief.technicalConsiderations
      .map((t) => `- ${t.area} [${t.status}]: ${t.value}`)
      .join('\n'),
  );
  pushSection(
    'dependencies_and_constraints',
    '10. Dependencies & Constraints',
    [
      ...brief.dependenciesAndConstraints.dependencies.map(
        (d) => `- ${d.sourceId} ${d.relationshipType} ${d.targetId} (${d.origin}): ${d.explanation}`,
      ),
      ...brief.dependenciesAndConstraints.constraints.map((c) => `- Constraint: ${c}`),
    ].join('\n') || 'None.',
  );
  pushSection(
    'implementation_plan',
    '11. Implementation Plan',
    brief.implementationPlan.stages
      .map((s) => `- Stage ${s.order}: ${s.stageName} — ${s.requirementIds.join(', ')}`)
      .join('\n') || 'None.',
  );
  pushSection(
    'assumptions_and_decisions',
    '12. Assumptions, Unresolved Decisions & Recommendations',
    [
      `Confirmed: ${brief.assumptionsAndDecisions.confirmedInformation.join('; ') || 'None'}`,
      `Inferred Assumptions: ${brief.assumptionsAndDecisions.inferredAssumptions.join('; ') || 'None'}`,
      `Unresolved Decisions: ${brief.assumptionsAndDecisions.unresolvedDecisions.join('; ') || 'None'}`,
      `Recommendations: ${brief.assumptionsAndDecisions.recommendations.join('; ') || 'None'}`,
    ].join('\n'),
  );
  pushSection(
    'risks_and_mitigations',
    '13. Risks & Mitigations',
    brief.risksAndMitigations
      .map((r) => `- ${r.id} [${r.severity}] ${r.title}: ${r.description}`)
      .join('\n') || 'None.',
  );
  pushSection(
    'acceptance_criteria',
    '14. Acceptance Criteria',
    brief.acceptanceCriteria
      .map(
        (c) =>
          `- ${c.id} (${c.requirementId}) [${c.status}${c.requiresClientApproval ? ', client approval required' : ''}]: ${c.description}`,
      )
      .join('\n') || 'None.',
  );

  return lines.join('\n');
}

interface BriefSectionWrapperProps {
  sectionKey: string;
  defaultTitle: string;
  description?: string;
  removable?: boolean;
  edit?: BriefSectionEdit;
  isRemoved: boolean;
  onSaveEdit: (patch: Partial<Omit<BriefSectionEdit, 'updatedAt'>>) => void;
  onRestore: () => void;
  onToggleRemove: () => void;
  children: ReactNode;
}

function BriefSectionWrapper({
  sectionKey,
  defaultTitle,
  description,
  removable = false,
  edit,
  isRemoved,
  onSaveEdit,
  onRestore,
  onToggleRemove,
  children,
}: BriefSectionWrapperProps) {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(edit?.title ?? defaultTitle);
  const [draftContent, setDraftContent] = useState(edit?.content ?? '');
  const [draftNote, setDraftNote] = useState(edit?.note ?? '');

  function handleOpenEdit() {
    setDraftTitle(edit?.title ?? defaultTitle);
    setDraftContent(edit?.content ?? '');
    setDraftNote(edit?.note ?? '');
    setEditing(true);
  }

  function handleSave() {
    onSaveEdit({
      title: draftTitle.trim() || defaultTitle,
      content: draftContent.trim() || undefined,
      note: draftNote.trim() || undefined,
    });
    setEditing(false);
  }

  if (isRemoved) {
    return (
      <Card
        data-section-key={sectionKey}
        className="border-dashed bg-muted/40 print:hidden"
      >
        <CardHeader className="flex flex-row items-center justify-between gap-2 py-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <EyeOff className="h-4 w-4" aria-hidden="true" />
            <span>Removed section: {edit?.title ?? defaultTitle}</span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onToggleRemove}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Restore section</span>
          </Button>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card
      data-section-key={sectionKey}
      className="break-inside-avoid print:border-slate-300 print:shadow-none"
    >
      <CardHeader className="flex flex-wrap items-start justify-between gap-3 pb-3 sm:flex-row">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">{edit?.title ?? defaultTitle}</CardTitle>
            {edit ? (
              <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[11px] font-medium text-sky-800">
                Edited
              </span>
            ) : null}
          </div>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 print:hidden">
          {!editing ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenEdit}
              aria-label={`Edit ${defaultTitle}`}
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </Button>
          ) : null}
          {edit ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRestore}
              aria-label={`Restore AI content for ${defaultTitle}`}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restore AI content</span>
            </Button>
          ) : null}
          {removable ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onToggleRemove}
              aria-label={`Remove ${defaultTitle}`}
            >
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Remove</span>
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {editing ? (
          <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3">
            <div className="space-y-1">
              <label
                htmlFor={`${sectionKey}-title-input`}
                className="text-xs font-medium text-foreground"
              >
                Section heading
              </label>
              <input
                id={`${sectionKey}-title-input`}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor={`${sectionKey}-content-input`}
                className="text-xs font-medium text-foreground"
              >
                Custom override content (leave empty to keep structured view)
              </label>
              <Textarea
                id={`${sectionKey}-content-input`}
                rows={4}
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                placeholder="Write custom client-ready text for this section..."
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor={`${sectionKey}-note-input`}
                className="text-xs font-medium text-foreground"
              >
                Reviewer note (optional)
              </label>
              <input
                id={`${sectionKey}-note-input`}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="Document context or pending client confirmation..."
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" onClick={handleSave}>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save edit</span>
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}

        {edit?.content ? (
          <div className="whitespace-pre-wrap rounded-md border border-border bg-background p-3 text-sm leading-relaxed text-foreground">
            {edit.content}
          </div>
        ) : (
          children
        )}

        {edit?.note ? (
          <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <strong>Reviewer note:</strong> {edit.note}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function RequirementTable({ items }: { items: BriefRequirementEntry[] }) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No requirements recorded in this category.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((req) => (
        <div
          key={req.requirementId}
          className="rounded-md border border-border bg-background p-3 space-y-2"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-foreground">
                <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                  {req.requirementId}
                </span>
                {req.title}
              </p>
              <p className="text-sm text-muted-foreground">{req.description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-medium text-foreground">
                {formatStatusLabel(req.priority)}
              </span>
              <span className="rounded border border-border bg-background px-1.5 py-0.5 text-muted-foreground">
                {formatStatusLabel(req.moscow)}
              </span>
              <span className="rounded border border-border bg-background px-1.5 py-0.5 text-muted-foreground">
                {formatStatusLabel(req.evidenceClassification)}
              </span>
              <span className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-muted-foreground">
                {req.verificationStatus}
              </span>
              <span className="rounded border border-border bg-background px-1.5 py-0.5 text-muted-foreground">
                Approval: {formatStatusLabel(req.approvalStatus)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <span>Category: {req.category}</span>
            {req.dependencies.length > 0 ? (
              <span>Dependencies: {req.dependencies.join(', ')}</span>
            ) : null}
            {req.evidenceIds.length > 0 ? (
              <span className="font-mono">Evidence: {req.evidenceIds.join(', ')}</span>
            ) : null}
            {req.sourceIds.length > 0 ? (
              <span className="font-mono">Sources: {req.sourceIds.join(', ')}</span>
            ) : null}
          </div>

          {req.acceptanceCriteria.length > 0 ? (
            <ul className="space-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
              {req.acceptanceCriteria.map((criterion, idx) => (
                <li key={`${req.requirementId}-ac-${idx}`}>
                  <span className="mr-1.5 rounded border border-border bg-muted px-1 py-0.5 text-[10px] font-medium text-foreground">
                    {criterion.status === 'established' ? 'Established' : 'Proposed'}
                  </span>
                  {criterion.statement}
                  {criterion.requiresClientApproval ? (
                    <span className="ml-1 text-amber-700">(client approval required)</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function ProjectBriefPanel({
  canGenerate,
  missingPrerequisites,
  briefReport,
  resultOrigin = null,
  hasActivePipelineJob = false,
  isGenerating,
  briefError,
  briefEdits,
  removedBriefSections,
  briefApprovalStatus,
  onGenerate,
  onUpdateSectionEdit,
  onRestoreSection,
  onToggleRemoveSection,
  onSetApprovalStatus,
  onNavigateToAnalysis,
}: ProjectBriefPanelProps) {
  const { copy, isCopied } = useClipboard();

  const effectiveApproval: BriefApprovalStatus = briefReport?.isStale
    ? 'stale'
    : briefApprovalStatus;

  const hasEdits = Object.keys(briefEdits).length > 0;

  function handleGenerateClick() {
    if (briefReport && hasEdits) {
      const confirmed = window.confirm(
        'Regenerating the brief will refresh AI narrative prose while keeping your edited sections preserved. Continue?',
      );
      if (!confirmed) return;
    }
    onGenerate();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 print:block">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Project Brief
            </h1>
            {briefReport ? (
              <span
                className={`rounded border px-2 py-0.5 text-xs font-medium ${APPROVAL_BADGE_STYLES[effectiveApproval]}`}
              >
                {formatStatusLabel(effectiveApproval)}
              </span>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            Evidence-backed brief consolidated from Phases 3–7. AI generates narrative prose only;
            all requirement IDs, priorities, verification statuses, and dependencies are enforced
            deterministically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {briefReport ? (
            <>
              <label htmlFor="brief-approval-select" className="sr-only">
                Brief approval status
              </label>
              <select
                id="brief-approval-select"
                value={briefApprovalStatus}
                onChange={(e) => onSetApprovalStatus(e.target.value as BriefApprovalStatus)}
                className="h-9 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground"
              >
                {APPROVAL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <CopyButton
                label="Copy Brief"
                copiedLabel="Brief Copied"
                variant="outline"
                copied={isCopied('phase8-brief')}
                onCopy={() =>
                  void copy(
                    buildCopyText(briefReport, briefEdits, removedBriefSections),
                    'phase8-brief',
                  )
                }
              />
            </>
          ) : null}
          <Button
            type="button"
            disabled={!canGenerate || isGenerating}
            onClick={handleGenerateClick}
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Generating Brief...</span>
              </>
            ) : (
              <>
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>{briefReport ? 'Regenerate Brief' : 'Generate Project Brief'}</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {briefError ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {briefError}
        </div>
      ) : null}

      {!canGenerate ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Complete analysis stages first</CardTitle>
            <CardDescription>
              The structured project brief consolidates verified outputs from all earlier phases.
              Please complete the remaining stages before generating the brief:
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {missingPrerequisites.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <Button type="button" variant="outline" size="sm" onClick={onNavigateToAnalysis}>
              Return to Project Analysis
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {canGenerate && !briefReport && !isGenerating ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ready to generate structured project brief</CardTitle>
            <CardDescription>
              Brief generation runs a dedicated AI synthesis pass to write executive summary and
              objective narratives while deterministically preserving all verified data from Phases
              3–7. Generation is manually triggered to avoid unnecessary API usage.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button type="button" onClick={handleGenerateClick}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>Generate Project Brief</span>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {briefReport ? (
        <div className="space-y-4">
          {resultOrigin === 'manual' ? (
            <div
              role="note"
              className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
            >
              <strong>Generated manually in this session</strong> — not persisted to{' '}
              {hasActivePipelineJob
                ? 'the active pipeline job. Phase 8 progress reflects pipeline execution only.'
                : 'a pipeline job.'}
            </div>
          ) : resultOrigin === 'pipeline' ? (
            <div
              role="note"
              className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900"
            >
              <strong>Persisted in pipeline job</strong> — generated and saved during pipeline
              Phase 8 execution.
            </div>
          ) : null}
          {briefReport.isStale ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">This project brief is stale</p>
                <p className="text-xs">
                  Upstream analysis changed after this brief was generated. Regenerate to refresh
                  structured data (your section edits will be preserved).
                </p>
                {briefReport.staleReasons.length > 0 ? (
                  <ul className="list-disc pl-4 text-xs">
                    {briefReport.staleReasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card className="p-3">
              <p className="text-xs text-muted-foreground">Brief ID</p>
              <p className="font-mono text-sm font-semibold text-foreground">
                {briefReport.briefId}
              </p>
            </Card>
            <Card className="p-3">
              <p className="text-xs text-muted-foreground">Sections</p>
              <p className="text-lg font-semibold text-foreground">
                {briefReport.summary.sectionCount}
              </p>
            </Card>
            <Card className="p-3">
              <p className="text-xs text-muted-foreground">Requirements</p>
              <p className="text-lg font-semibold text-foreground">
                {briefReport.summary.totalRequirements}
              </p>
            </Card>
            <Card className="p-3">
              <p className="text-xs text-muted-foreground">Critical / High</p>
              <p className="text-lg font-semibold text-foreground">
                {briefReport.summary.criticalAndHighCount}
              </p>
            </Card>
            <Card className="p-3">
              <p className="text-xs text-muted-foreground">Pending Approval Items</p>
              <p className="text-lg font-semibold text-foreground">
                {briefReport.summary.itemsRequiringApproval}
              </p>
            </Card>
          </div>

          {briefReport.warnings.length > 0 ? (
            <div className="rounded-md border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground space-y-1">
              <p className="font-semibold text-foreground">Traceability & Integrity Notes</p>
              <ul className="list-disc pl-4 space-y-0.5">
                {briefReport.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <BriefSectionWrapper
            sectionKey="overview"
            defaultTitle="1. Project Overview"
            edit={briefEdits.overview}
            isRemoved={Boolean(removedBriefSections.overview)}
            onSaveEdit={(patch) => onUpdateSectionEdit('overview', patch)}
            onRestore={() => onRestoreSection('overview')}
            onToggleRemove={() => onToggleRemoveSection('overview')}
          >
            <div className="space-y-3 text-sm">
              <p className="text-foreground">{briefReport.overview.description}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Project Type & Domain</p>
                  <p className="text-foreground">
                    {briefReport.overview.projectType} · {briefReport.overview.domain}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Primary Objective</p>
                  <p className="text-foreground">{briefReport.overview.primaryObjective}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Primary Users</p>
                  <p className="text-foreground">
                    {briefReport.overview.primaryUsers.join(', ') || 'Not specified'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Key Stakeholders</p>
                  <p className="text-foreground">
                    {briefReport.overview.keyStakeholders.join(', ') || 'Not specified'}
                  </p>
                </div>
              </div>
            </div>
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="executive_summary"
            defaultTitle="2. Executive Summary"
            edit={briefEdits.executive_summary}
            isRemoved={Boolean(removedBriefSections.executive_summary)}
            onSaveEdit={(patch) => onUpdateSectionEdit('executive_summary', patch)}
            onRestore={() => onRestoreSection('executive_summary')}
            onToggleRemove={() => onToggleRemoveSection('executive_summary')}
          >
            <div className="space-y-3 text-sm">
              <p className="leading-relaxed text-foreground">
                {briefReport.executiveSummary.narrative}
              </p>
              {briefReport.executiveSummary.keyCapabilities.length > 0 ? (
                <div>
                  <p className="text-xs font-semibold text-foreground mb-1">Key Capabilities</p>
                  <ul className="list-disc pl-5 space-y-0.5 text-muted-foreground">
                    {briefReport.executiveSummary.keyCapabilities.map((cap) => (
                      <li key={cap}>{cap}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {briefReport.executiveSummary.importantUnresolvedDecisions.length > 0 ? (
                <div>
                  <p className="text-xs font-semibold text-amber-800 mb-1">
                    Important Unresolved Decisions
                  </p>
                  <ul className="list-disc pl-5 space-y-0.5 text-amber-900">
                    {briefReport.executiveSummary.importantUnresolvedDecisions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <p className="font-mono text-[11px] text-muted-foreground">
                Basis: {briefReport.executiveSummary.traceability.basis} · Reqs:{' '}
                {briefReport.executiveSummary.traceability.requirementIds.length} · Evidence:{' '}
                {briefReport.executiveSummary.traceability.evidenceIds.length} · Sources:{' '}
                {briefReport.executiveSummary.traceability.sourceIds.join(', ') || 'none'}
              </p>
            </div>
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="business_objectives"
            defaultTitle="3. Business Objectives"
            removable
            edit={briefEdits.business_objectives}
            isRemoved={Boolean(removedBriefSections.business_objectives)}
            onSaveEdit={(patch) => onUpdateSectionEdit('business_objectives', patch)}
            onRestore={() => onRestoreSection('business_objectives')}
            onToggleRemove={() => onToggleRemoveSection('business_objectives')}
          >
            <div className="space-y-2">
              {briefReport.businessObjectives.map((obj) => (
                <div key={obj.id} className="rounded-md border border-border p-3 text-sm space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-foreground">
                      <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                        {obj.id}
                      </span>
                      {obj.title}
                    </p>
                    <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] text-foreground">
                      {obj.reviewStatus === 'confirmed' ? 'Confirmed' : 'Needs Review'}
                    </span>
                  </div>
                  <p className="text-muted-foreground">{obj.description}</p>
                  <p className="text-xs text-muted-foreground">
                    <strong>Business value:</strong> {obj.businessValue}
                    {obj.relatedRequirementIds.length > 0
                      ? ` · Linked: ${obj.relatedRequirementIds.join(', ')}`
                      : ''}
                  </p>
                </div>
              ))}
            </div>
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="scope"
            defaultTitle="4. Scope Summary"
            description="Missing and inferred requirements are listed under Not Yet Decided rather than excluded."
            edit={briefEdits.scope}
            isRemoved={Boolean(removedBriefSections.scope)}
            onSaveEdit={(patch) => onUpdateSectionEdit('scope', patch)}
            onRestore={() => onRestoreSection('scope')}
            onToggleRemove={() => onToggleRemoveSection('scope')}
          >
            <div className="grid gap-3 md:grid-cols-3 text-sm">
              <div className="rounded-md border border-emerald-200 bg-emerald-50/40 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-emerald-900">In Scope</p>
                {briefReport.scope.inScope.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No confirmed items yet.</p>
                ) : (
                  <ul className="space-y-1 text-xs text-emerald-950">
                    {briefReport.scope.inScope.map((item, idx) => (
                      <li key={`in-${idx}`}>
                        {item.text}
                        {item.requirementIds.length > 0
                          ? ` (${item.requirementIds.join(', ')})`
                          : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-md border border-border bg-muted/40 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-foreground">Explicitly Out of Scope</p>
                {briefReport.scope.outOfScope.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No explicit exclusions stated in the original request.
                  </p>
                ) : (
                  <ul className="space-y-1 text-xs text-foreground">
                    {briefReport.scope.outOfScope.map((item, idx) => (
                      <li key={`out-${idx}`}>{item.text}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-md border border-amber-200 bg-amber-50/40 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-amber-900">Not Yet Decided</p>
                {briefReport.scope.notYetDecided.length === 0 ? (
                  <p className="text-xs text-muted-foreground">None pending.</p>
                ) : (
                  <ul className="space-y-1 text-xs text-amber-950">
                    {briefReport.scope.notYetDecided.map((item, idx) => (
                      <li key={`nyd-${idx}`}>
                        {item.text}
                        {item.requirementIds.length > 0
                          ? ` (${item.requirementIds.join(', ')})`
                          : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="functional_requirements"
            defaultTitle="5. Functional Requirements"
            edit={briefEdits.functional_requirements}
            isRemoved={Boolean(removedBriefSections.functional_requirements)}
            onSaveEdit={(patch) => onUpdateSectionEdit('functional_requirements', patch)}
            onRestore={() => onRestoreSection('functional_requirements')}
            onToggleRemove={() => onToggleRemoveSection('functional_requirements')}
          >
            <RequirementTable items={briefReport.functionalRequirements} />
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="non_functional_requirements"
            defaultTitle="6. Non-Functional Requirements"
            edit={briefEdits.non_functional_requirements}
            isRemoved={Boolean(removedBriefSections.non_functional_requirements)}
            onSaveEdit={(patch) => onUpdateSectionEdit('non_functional_requirements', patch)}
            onRestore={() => onRestoreSection('non_functional_requirements')}
            onToggleRemove={() => onToggleRemoveSection('non_functional_requirements')}
          >
            <RequirementTable items={briefReport.nonFunctionalRequirements} />
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="users_and_stakeholders"
            defaultTitle="7. Users & Stakeholders"
            removable
            edit={briefEdits.users_and_stakeholders}
            isRemoved={Boolean(removedBriefSections.users_and_stakeholders)}
            onSaveEdit={(patch) => onUpdateSectionEdit('users_and_stakeholders', patch)}
            onRestore={() => onRestoreSection('users_and_stakeholders')}
            onToggleRemove={() => onToggleRemoveSection('users_and_stakeholders')}
          >
            {briefReport.usersAndStakeholders.length === 0 ? (
              <p className="text-sm text-muted-foreground">No stakeholders recorded.</p>
            ) : (
              <div className="space-y-2 text-sm">
                {briefReport.usersAndStakeholders.map((person, idx) => (
                  <div
                    key={`${person.name}-${idx}`}
                    className="rounded-md border border-border p-3 space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-foreground">{person.name}</p>
                      <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                        {formatStatusLabel(person.roleType)} · {person.basis}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{person.responsibilities}</p>
                  </div>
                ))}
              </div>
            )}
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="user_workflows"
            defaultTitle="8. User Workflows"
            removable
            edit={briefEdits.user_workflows}
            isRemoved={Boolean(removedBriefSections.user_workflows)}
            onSaveEdit={(patch) => onUpdateSectionEdit('user_workflows', patch)}
            onRestore={() => onRestoreSection('user_workflows')}
            onToggleRemove={() => onToggleRemoveSection('user_workflows')}
          >
            {briefReport.userWorkflows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No workflows recorded.</p>
            ) : (
              <div className="space-y-3 text-sm">
                {briefReport.userWorkflows.map((wf, idx) => (
                  <div key={`${wf.name}-${idx}`} className="rounded-md border border-border p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-foreground">{wf.name}</p>
                      <span className="text-xs text-muted-foreground">
                        Actor: {wf.actor} · Basis: {wf.basis}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{wf.purpose}</p>
                    {wf.mainSteps.length > 0 ? (
                      <ol className="list-decimal pl-5 text-xs text-foreground space-y-0.5">
                        {wf.mainSteps.map((step, sIdx) => (
                          <li key={sIdx}>{step}</li>
                        ))}
                      </ol>
                    ) : null}
                    {wf.relatedRequirementIds.length > 0 ? (
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Related: {wf.relatedRequirementIds.join(', ')}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="technical_considerations"
            defaultTitle="9. Technical Considerations"
            description="Unstated areas are marked undecided; AI suggestions are non-binding recommendations."
            edit={briefEdits.technical_considerations}
            isRemoved={Boolean(removedBriefSections.technical_considerations)}
            onSaveEdit={(patch) => onUpdateSectionEdit('technical_considerations', patch)}
            onRestore={() => onRestoreSection('technical_considerations')}
            onToggleRemove={() => onToggleRemoveSection('technical_considerations')}
          >
            <div className="space-y-2 text-sm">
              {briefReport.technicalConsiderations.map((item, idx) => (
                <div key={`${item.area}-${idx}`} className="rounded-md border border-border p-3 space-y-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-foreground">{item.area}</p>
                    <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] text-foreground">
                      {formatStatusLabel(item.status)}
                    </span>
                  </div>
                  <p className="text-xs text-foreground">{item.value}</p>
                  <p className="text-[11px] text-muted-foreground">{item.basisNote}</p>
                </div>
              ))}
            </div>
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="dependencies_and_constraints"
            defaultTitle="10. Dependencies & Constraints"
            edit={briefEdits.dependencies_and_constraints}
            isRemoved={Boolean(removedBriefSections.dependencies_and_constraints)}
            onSaveEdit={(patch) => onUpdateSectionEdit('dependencies_and_constraints', patch)}
            onRestore={() => onRestoreSection('dependencies_and_constraints')}
            onToggleRemove={() => onToggleRemoveSection('dependencies_and_constraints')}
          >
            <div className="space-y-3 text-sm">
              <p className="text-xs text-muted-foreground">
                {briefReport.dependenciesAndConstraints.note}
              </p>
              {briefReport.dependenciesAndConstraints.dependencies.length > 0 ? (
                <ul className="space-y-1.5 text-xs">
                  {briefReport.dependenciesAndConstraints.dependencies.map((dep) => (
                    <li key={dep.id} className="rounded border border-border p-2">
                      <span className="font-mono font-semibold text-foreground">
                        {dep.sourceId} {dep.relationshipType} {dep.targetId}
                      </span>{' '}
                      <span className="rounded border border-border bg-muted px-1 py-0.5 text-[10px]">
                        {dep.origin}
                      </span>
                      <p className="mt-1 text-muted-foreground">{dep.explanation}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">No dependencies recorded.</p>
              )}
              {briefReport.dependenciesAndConstraints.constraints.length > 0 ? (
                <div>
                  <p className="text-xs font-semibold text-foreground mb-1">Constraints</p>
                  <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-0.5">
                    {briefReport.dependenciesAndConstraints.constraints.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="implementation_plan"
            defaultTitle="11. Implementation Plan"
            edit={briefEdits.implementation_plan}
            isRemoved={Boolean(removedBriefSections.implementation_plan)}
            onSaveEdit={(patch) => onUpdateSectionEdit('implementation_plan', patch)}
            onRestore={() => onRestoreSection('implementation_plan')}
            onToggleRemove={() => onToggleRemoveSection('implementation_plan')}
          >
            <div className="space-y-2.5 text-sm">
              <p className="text-xs text-muted-foreground">
                {briefReport.implementationPlan.note}
              </p>
              {briefReport.implementationPlan.stages.map((stage) => (
                <div key={stage.order} className="rounded-md border border-border p-3 space-y-1">
                  <p className="font-semibold text-foreground">
                    Stage {stage.order}: {stage.stageName}
                  </p>
                  <p className="text-xs text-muted-foreground">{stage.objective}</p>
                  <p className="font-mono text-[11px] text-foreground">
                    Requirements: {stage.requirementIds.join(', ') || 'None'}
                  </p>
                </div>
              ))}
            </div>
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="assumptions_and_decisions"
            defaultTitle="12. Assumptions, Unresolved Decisions & Recommendations"
            edit={briefEdits.assumptions_and_decisions}
            isRemoved={Boolean(removedBriefSections.assumptions_and_decisions)}
            onSaveEdit={(patch) => onUpdateSectionEdit('assumptions_and_decisions', patch)}
            onRestore={() => onRestoreSection('assumptions_and_decisions')}
            onToggleRemove={() => onToggleRemoveSection('assumptions_and_decisions')}
          >
            <div className="grid gap-3 md:grid-cols-2 text-xs">
              <div className="rounded-md border border-border p-3 space-y-1">
                <p className="font-semibold text-emerald-800">Confirmed Information</p>
                <ul className="list-disc pl-4 text-muted-foreground space-y-0.5">
                  {briefReport.assumptionsAndDecisions.confirmedInformation.length > 0 ? (
                    briefReport.assumptionsAndDecisions.confirmedInformation.map((i) => (
                      <li key={i}>{i}</li>
                    ))
                  ) : (
                    <li>None verified yet.</li>
                  )}
                </ul>
              </div>
              <div className="rounded-md border border-border p-3 space-y-1">
                <p className="font-semibold text-foreground">Inferred Assumptions</p>
                <ul className="list-disc pl-4 text-muted-foreground space-y-0.5">
                  {briefReport.assumptionsAndDecisions.inferredAssumptions.length > 0 ? (
                    briefReport.assumptionsAndDecisions.inferredAssumptions.map((i) => (
                      <li key={i}>{i}</li>
                    ))
                  ) : (
                    <li>None recorded.</li>
                  )}
                </ul>
              </div>
              <div className="rounded-md border border-border p-3 space-y-1">
                <p className="font-semibold text-amber-800">Unresolved Decisions</p>
                <ul className="list-disc pl-4 text-muted-foreground space-y-0.5">
                  {briefReport.assumptionsAndDecisions.unresolvedDecisions.length > 0 ? (
                    briefReport.assumptionsAndDecisions.unresolvedDecisions.map((i) => (
                      <li key={i}>{i}</li>
                    ))
                  ) : (
                    <li>None open.</li>
                  )}
                </ul>
              </div>
              <div className="rounded-md border border-border p-3 space-y-1">
                <p className="font-semibold text-foreground">Non-Binding Recommendations</p>
                <ul className="list-disc pl-4 text-muted-foreground space-y-0.5">
                  {briefReport.assumptionsAndDecisions.recommendations.length > 0 ? (
                    briefReport.assumptionsAndDecisions.recommendations.map((i) => (
                      <li key={i}>{i}</li>
                    ))
                  ) : (
                    <li>None.</li>
                  )}
                </ul>
              </div>
            </div>
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="risks_and_mitigations"
            defaultTitle="13. Risks & Mitigations"
            removable
            edit={briefEdits.risks_and_mitigations}
            isRemoved={Boolean(removedBriefSections.risks_and_mitigations)}
            onSaveEdit={(patch) => onUpdateSectionEdit('risks_and_mitigations', patch)}
            onRestore={() => onRestoreSection('risks_and_mitigations')}
            onToggleRemove={() => onToggleRemoveSection('risks_and_mitigations')}
          >
            {briefReport.risksAndMitigations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No risks documented.</p>
            ) : (
              <div className="space-y-2 text-sm">
                {briefReport.risksAndMitigations.map((risk) => (
                  <div key={risk.id} className="rounded-md border border-border p-3 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-foreground">
                        <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                          {risk.id}
                        </span>
                        {risk.title}
                      </p>
                      <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] text-foreground">
                        {formatStatusLabel(risk.severity)} · Needs Review
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{risk.description}</p>
                    {risk.mitigationSuggestion ? (
                      <p className="text-xs text-foreground">
                        <strong>Suggested mitigation:</strong> {risk.mitigationSuggestion}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </BriefSectionWrapper>

          <BriefSectionWrapper
            sectionKey="acceptance_criteria"
            defaultTitle="14. Acceptance Criteria"
            edit={briefEdits.acceptance_criteria}
            isRemoved={Boolean(removedBriefSections.acceptance_criteria)}
            onSaveEdit={(patch) => onUpdateSectionEdit('acceptance_criteria', patch)}
            onRestore={() => onRestoreSection('acceptance_criteria')}
            onToggleRemove={() => onToggleRemoveSection('acceptance_criteria')}
          >
            {briefReport.acceptanceCriteria.length === 0 ? (
              <p className="text-sm text-muted-foreground">No acceptance criteria recorded.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {briefReport.acceptanceCriteria.map((criterion) => (
                  <div key={criterion.id} className="rounded-md border border-border p-2.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-foreground">
                        {criterion.id} ({criterion.requirementId})
                      </span>
                      <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                        {criterion.status === 'established' ? 'Established' : 'Proposed'}
                        {criterion.requiresClientApproval ? ' · Client Approval Required' : ''}
                      </span>
                    </div>
                    <p className="text-foreground">{criterion.description}</p>
                    <p className="text-muted-foreground">{criterion.basisNote}</p>
                  </div>
                ))}
              </div>
            )}
          </BriefSectionWrapper>

          <p className="text-[11px] text-muted-foreground">
            Generated with {briefReport.meta.model} (prompt v{briefReport.meta.promptVersion}) at{' '}
            {briefReport.meta.generatedAt}.
          </p>
        </div>
      ) : null}
    </div>
  );
}
