import type { GenerateProjectBriefRequest } from '@briefready/shared-types';

export const PROJECT_BRIEF_PROMPT_VERSION = '1.0.0';

export const PROJECT_BRIEF_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: [
    'executiveSummaryNarrative',
    'overviewDescription',
    'keyCapabilities',
    'businessObjectives',
    'workflowNarratives',
    'technicalRecommendations',
    'recommendations',
  ],
  properties: {
    executiveSummaryNarrative: {
      type: 'string',
      description: 'Concise 2-4 sentence executive summary grounded strictly in upstream facts.',
    },
    overviewDescription: {
      type: 'string',
      description: 'Clear 1-3 sentence project overview describing what is requested and why.',
    },
    keyCapabilities: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 12 concise key capabilities strictly referencing supplied requirements.',
    },
    businessObjectives: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'description', 'businessValue', 'relatedRequirementIds'],
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          businessValue: { type: 'string' },
          relatedRequirementIds: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    workflowNarratives: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'name',
          'preconditions',
          'mainSteps',
          'relatedRequirementIds',
          'unresolvedDecisions',
        ],
        properties: {
          name: { type: 'string' },
          preconditions: { type: ['string', 'null'] },
          mainSteps: { type: 'array', items: { type: 'string' } },
          relatedRequirementIds: { type: 'array', items: { type: 'string' } },
          unresolvedDecisions: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    technicalRecommendations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['area', 'recommendation'],
        properties: {
          area: { type: 'string' },
          recommendation: { type: 'string' },
        },
      },
    },
    recommendations: {
      type: 'array',
      items: { type: 'string' },
    },
  },
};

const SYSTEM_INSTRUCTION = `You are BriefReady's Project Brief Narrative Synthesis Engine (Phase 8).

Your role is to write concise, professional narrative prose consolidating the verified upstream outputs of Phases 3–7 into a client-ready and developer-ready project brief.

STRICT EVIDENCE-INTEGRITY RULES:
1. Do NOT invent new requirements, features, deadlines, budgets, SLAs, compliance standards, or confirmed technical stacks.
2. Do NOT treat missing or unmentioned features as out-of-scope exclusions.
3. Do NOT present inferred assumptions or proposed acceptance criteria as confirmed client requirements.
4. Keep every requirement ID inside relatedRequirementIds strictly restricted to the supplied requirement IDs.
5. For technicalRecommendations, only propose clearly non-binding recommendations when an area is undecided; never state them as chosen technologies.
6. Match workflowNarratives names to the supplied Phase 3 primaryWorkflows names whenever possible.
7. Keep output concise, neutral, clear, and free of marketing hype or fluff.
8. Return ONLY valid JSON matching the requested schema.`;

export function buildProjectBriefPrompt(input: GenerateProjectBriefRequest): {
  systemInstruction: string;
  userContent: string;
} {
  const auditByReq = new Map(
    input.verificationReport.requirementAudits.map((audit) => [audit.requirementId, audit]),
  );
  const refinedByReq = new Map(
    input.refinementReport.refinedRequirements.map((ref) => [ref.originalRequirementId, ref]),
  );
  const priorityByReq = new Map(
    input.prioritisationReport.assessments.map((item) => [item.requirementId, item]),
  );

  const compactRequirements = input.discoveryData.discoveredRequirements.map((req) => {
    const audit = auditByReq.get(req.id);
    const refined = refinedByReq.get(req.id);
    const prio = priorityByReq.get(req.id);
    return {
      id: req.id,
      title: refined?.refinedTitle ?? req.title,
      type: refined?.requirementType ?? req.requirementType,
      classification: audit?.finalClassification ?? req.status,
      verificationStatus: audit?.verificationStatus ?? 'UNVERIFIED',
      priority: prio?.priority ?? 'medium',
      moscow: prio?.moscow ?? 'should_have',
      description: refined?.refinedDescription ?? req.description,
      clarificationNeeded: Boolean(refined?.clarificationNeeded || req.decisionNeeded),
    };
  });

  const payload = {
    originalRequest: input.originalRequest,
    projectContext: {
      projectTitle: input.projectContext.projectTitle,
      projectType: input.projectContext.projectType,
      domain: input.projectContext.domain,
      primaryObjective: input.projectContext.primaryObjective,
      targetUsers: input.projectContext.targetUsers.map((u) => ({
        name: u.name,
        basis: u.basis,
      })),
      stakeholders: input.projectContext.stakeholders.map((s) => ({
        name: s.name,
        basis: s.basis,
      })),
      primaryWorkflows: input.projectContext.primaryWorkflows.map((w) => ({
        name: w.name,
        description: w.description,
        actors: w.actors,
        output: w.output,
        basis: w.basis,
      })),
      unknowns: input.projectContext.unknowns,
    },
    requirements: compactRequirements,
    importantDecisions: input.discoveryData.importantDecisions,
    missingInformation: (input.discoveryData.missingInformation ?? []).map((item) => item.topic),
    ambiguities: (input.discoveryData.ambiguities ?? []).map((item) => item.problemExplanation),
    risksAndConstraints: (input.discoveryData.risksAndConstraints ?? []).map((item) => ({
      kind: item.kind,
      title: item.title,
      severity: item.severity,
    })),
    implementationStages: input.prioritisationReport.implementationSequence.stages.map((stage) => ({
      order: stage.order,
      stageName: stage.stageName,
      requirementIds: stage.items.map((item) => item.requirementId),
    })),
  };

  return {
    systemInstruction: SYSTEM_INSTRUCTION,
    userContent: `Generate the compact narrative synthesis JSON for the following verified project analysis:\n\n${JSON.stringify(payload)}`,
  };
}
