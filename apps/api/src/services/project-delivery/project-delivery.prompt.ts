import type { GenerateProjectDeliveryRequest } from '@briefready/shared-types';

export const PROJECT_DELIVERY_PROMPT_VERSION = '1.0.0';

export const PROJECT_DELIVERY_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['deliverables', 'questions', 'definitionOfDone'],
  properties: {
    deliverables: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'tempKey',
          'parentTempKey',
          'title',
          'description',
          'category',
          'classification',
          'relatedRequirementIds',
          'relatedAcceptanceCriteriaIds',
          'assumptions',
          'exclusions',
          'completionConditions',
          'rationale',
        ],
        properties: {
          tempKey: { type: 'string' },
          parentTempKey: { type: ['string', 'null'] },
          title: { type: 'string' },
          description: { type: 'string' },
          category: { type: 'string' },
          classification: {
            type: 'string',
            enum: ['established', 'proposed', 'unresolved', 'out_of_scope'],
          },
          relatedRequirementIds: { type: 'array', items: { type: 'string' } },
          relatedAcceptanceCriteriaIds: { type: 'array', items: { type: 'string' } },
          assumptions: { type: 'array', items: { type: 'string' } },
          exclusions: { type: 'array', items: { type: 'string' } },
          completionConditions: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['statement', 'status'],
              properties: {
                statement: { type: 'string' },
                status: { type: 'string', enum: ['established', 'proposed'] },
              },
            },
          },
          rationale: { type: 'string' },
        },
      },
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'questionTitle',
          'questionText',
          'category',
          'relatedRequirementIds',
          'relatedDeliverableTempKeys',
          'originatingIssueIds',
          'priority',
          'urgency',
          'impactIfUnanswered',
          'suggestedAnswerOptions',
          'rationale',
        ],
        properties: {
          questionTitle: { type: 'string' },
          questionText: { type: 'string' },
          category: { type: 'string' },
          relatedRequirementIds: { type: 'array', items: { type: 'string' } },
          relatedDeliverableTempKeys: { type: 'array', items: { type: 'string' } },
          originatingIssueIds: { type: 'array', items: { type: 'string' } },
          priority: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          urgency: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          impactIfUnanswered: { type: 'string' },
          suggestedAnswerOptions: { type: 'array', items: { type: 'string' } },
          rationale: { type: 'string' },
        },
      },
    },
    definitionOfDone: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'title',
          'description',
          'level',
          'relatedRequirementIds',
          'relatedDeliverableTempKeys',
          'relatedAcceptanceCriteriaIds',
          'category',
          'verificationMethod',
          'evidenceRequired',
          'priority',
          'requiresClientApproval',
          'rationale',
        ],
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          level: { type: 'string', enum: ['requirement', 'deliverable', 'project'] },
          relatedRequirementIds: { type: 'array', items: { type: 'string' } },
          relatedDeliverableTempKeys: { type: 'array', items: { type: 'string' } },
          relatedAcceptanceCriteriaIds: { type: 'array', items: { type: 'string' } },
          category: { type: 'string' },
          verificationMethod: {
            type: 'string',
            enum: [
              'Functional Testing',
              'Manual Review',
              'Automated Testing',
              'Integration Testing',
              'Security Review',
              'Performance Testing',
              'Accessibility Review',
              'Documentation Review',
              'Client Acceptance',
              'Deployment Verification',
            ],
          },
          evidenceRequired: { type: 'string' },
          priority: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          requiresClientApproval: { type: 'boolean' },
          rationale: { type: 'string' },
        },
      },
    },
  },
};

const SYSTEM_INSTRUCTION = `You are BriefReady's Project Delivery Planning Engine (Phase 9).

Generate three concise, evidence-backed outputs from the verified Phases 3–8 project analysis:
1. Project Deliverables Specification (use tempKey like "D1", "D2", and parentTempKey when decomposing into independently reviewable child components).
2. Client Clarification Questions (grounded strictly in real unknowns, missing info, ambiguities, Phase 5 issues, Phase 6 clarifications, Phase 7 unresolved dependencies, and Phase 8 unresolved decisions).
3. Three-level Definition of Done (requirement, deliverable, and project levels).

MANDATORY INTEGRITY RULES:
1. Do NOT use hardcoded industry checklists; derive every deliverable, question, and DoD item strictly from the supplied project.
2. Never invent deadlines, budgets, contractual obligations, compliance certifications, performance thresholds, or client answers.
3. Never classify missing or unmentioned features as "out_of_scope" — only explicitly excluded items may be out_of_scope.
4. Only reference requirement IDs, acceptance criterion IDs, and issue IDs that appear in the supplied payload.
5. Keep completion conditions "established" only when directly supported by confirmed requirements; mark extra suggestions "proposed".
6. Avoid duplicate questions asking for the same decision.
7. Keep descriptions crisp and concise so the entire structured JSON completes cleanly.
8. Return ONLY valid JSON matching the schema.`;

export function buildProjectDeliveryPrompt(input: GenerateProjectDeliveryRequest): {
  systemInstruction: string;
  userContent: string;
} {
  const auditByReq = new Map(
    input.verificationReport.requirementAudits.map((a) => [a.requirementId, a]),
  );
  const refinedByReq = new Map(
    input.refinementReport.refinedRequirements.map((r) => [r.originalRequirementId, r]),
  );
  const prioByReq = new Map(
    input.prioritisationReport.assessments.map((p) => [p.requirementId, p]),
  );

  const requirements = input.discoveryData.discoveredRequirements.map((req) => {
    const audit = auditByReq.get(req.id);
    const refined = refinedByReq.get(req.id);
    const prio = prioByReq.get(req.id);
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
      clarificationQuestion: refined?.clarificationQuestion ?? req.clarificationQuestion ?? null,
      acceptanceCriteria: (refined?.proposedAcceptanceCriteria ?? []).map((ac) => ({
        id: ac.id,
        status: ac.status,
        statement: ac.statement,
      })),
    };
  });

  const payload = {
    project: {
      name: input.projectBrief.overview.projectName,
      type: input.projectBrief.overview.projectType,
      domain: input.projectBrief.overview.domain,
      primaryObjective: input.projectBrief.overview.primaryObjective,
      explicitlyOutOfScope: input.projectBrief.scope.outOfScope.map((i) => i.text),
      notYetDecided: input.projectBrief.scope.notYetDecided.map((i) => i.text),
    },
    requirements,
    dependencies: input.prioritisationReport.dependencyGraph.edges.map((e) => ({
      sourceId: e.sourceId,
      targetId: e.targetId,
      relationshipType: e.relationshipType,
      origin: e.origin,
    })),
    implementationStages: input.prioritisationReport.implementationSequence.stages.map((s) => ({
      order: s.order,
      stageName: s.stageName,
      requirementIds: s.items.map((i) => i.requirementId),
    })),
    uncertainties: {
      phase3Unknowns: input.projectContext.unknowns.map((u) => `${u.topic}: ${u.description}`),
      phase4Missing: (input.discoveryData.missingInformation ?? []).map((m) => ({
        id: m.id,
        topic: m.topic,
        question: m.clarificationQuestion,
      })),
      phase4Ambiguities: (input.discoveryData.ambiguities ?? []).map((a) => ({
        id: a.id,
        issue: a.problemExplanation,
        question: a.clarificationQuestion,
      })),
      phase5Issues: input.verificationReport.issues.map((i) => ({
        id: i.issueId,
        type: i.issueType,
        requirementId: i.requirementId,
        message: i.message,
      })),
      phase8UnresolvedDecisions: input.projectBrief.assumptionsAndDecisions.unresolvedDecisions,
    },
  };

  return {
    systemInstruction: SYSTEM_INSTRUCTION,
    userContent: `Generate the structured Phase 9 deliverables, client clarification questions, and 3-level Definition of Done JSON for this project:\n\n${JSON.stringify(payload)}`,
  };
}
