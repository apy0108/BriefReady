import type {
  ArtifactLabel,
  BriefSection,
  ClientQuestion,
  DefinitionOfDoneItem,
  Deliverable,
  PriorityLevel,
  ProjectAnalysis,
  ProjectBrief,
  Requirement,
} from '@/types/domain';

export const BRIEF_SECTION_ORDER: ReadonlyArray<keyof ProjectBrief> = [
  'overview',
  'objectives',
  'confirmedRequirements',
  'features',
  'deliverables',
  'timeline',
  'budget',
  'clientResponsibilities',
  'developerResponsibilities',
  'unresolvedDecisions',
  'technicalConsiderations',
];

export const ARTIFACT_LABEL_TEXT: Record<ArtifactLabel, string> = {
  confirmed: 'Confirmed by request',
  suggested: 'Suggested criterion',
  to_be_confirmed: 'To be confirmed',
};

export function summarizeRequirements(requirements: Requirement[]) {
  let confirmed = 0;
  let unclear = 0;
  let missing = 0;

  for (const req of requirements) {
    if (req.status === 'CONFIRMED') confirmed += 1;
    else if (req.status === 'UNCLEAR') unclear += 1;
    else missing += 1;
  }

  return {
    total: requirements.length,
    confirmed,
    unclear,
    missing,
  };
}

export function formatBriefSectionText(section: BriefSection): string {
  const statusTag = ARTIFACT_LABEL_TEXT[section.epistemicLabel];
  return `## ${section.heading} (${statusTag})\n\n${section.content.trim() || 'To be confirmed'}`;
}

export function formatFullBriefText(analysis: ProjectAnalysis, brief: ProjectBrief): string {
  const header = [
    `# ${analysis.projectContext.title}`,
    `Mode: ${analysis.analysisMode === 'deep' ? 'Deep Analysis' : 'Essential Analysis'}`,
    `Notice: Generated from Phase 2 demo/mock analysis — review all items before client sign-off.`,
  ].join('\n');

  const sections = BRIEF_SECTION_ORDER.map((key) => formatBriefSectionText(brief[key]));
  return [header, ...sections].join('\n\n---\n\n');
}

export function formatDeliverablesChecklist(deliverables: Deliverable[]): string {
  const header = '# Deliverables Checklist';
  if (deliverables.length === 0) {
    return `${header}\n\nNo deliverables listed.`;
  }

  const lines = deliverables.map((item) => {
    const checkbox = item.status === 'complete' ? '[x]' : '[ ]';
    const label =
      item.sourceLabel === 'confirmed'
        ? 'Confirmed'
        : item.sourceLabel === 'suggested'
          ? 'Suggested'
          : 'To be confirmed';
    return `- ${checkbox} **${item.title}** (${item.priority} | ${label}) — ${item.description}`;
  });

  return `${header}\n\n${lines.join('\n')}`;
}

export function formatClientQuestions(questions: ClientQuestion[]): string {
  const priorities: PriorityLevel[] = ['HIGH', 'MEDIUM', 'LOW'];
  const header = '# Client Clarification Questions';

  if (questions.length === 0) {
    return `${header}\n\nNo open questions.`;
  }

  const groups = priorities
    .map((priority) => {
      const group = questions.filter((q) => q.priority === priority);
      if (group.length === 0) return null;
      const heading = `## ${priority.charAt(0) + priority.slice(1).toLowerCase()} Priority`;
      const items = group.map(
        (q, index) => `${index + 1}. ${q.question}\n   Why we're asking: ${q.reason}`,
      );
      return `${heading}\n\n${items.join('\n\n')}`;
    })
    .filter((block): block is string => block !== null);

  return `${header}\n\n${groups.join('\n\n')}`;
}

export function formatDefinitionOfDone(items: DefinitionOfDoneItem[]): string {
  const header = '# Definition of Done';
  if (items.length === 0) {
    return `${header}\n\nNo acceptance criteria defined.`;
  }

  const lines = items.map((item) => {
    const checkbox = item.status === 'complete' ? '[x]' : '[ ]';
    const label = ARTIFACT_LABEL_TEXT[item.label];
    return `- ${checkbox} ${item.description} (${label} | Verification: ${item.verificationMethod})`;
  });

  return `${header}\n\n${lines.join('\n')}`;
}
