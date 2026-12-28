import type { RawProjectBriefOutput } from '@briefready/schemas';
import type {
  BriefAcceptanceCriterion,
  BriefBusinessObjective,
  BriefDependencyEntry,
  BriefImplementationStage,
  BriefRequirementEntry,
  BriefRiskEntry,
  BriefScopeSection,
  BriefStakeholderEntry,
  BriefTechnicalItem,
  BriefTraceability,
  BriefWorkflowEntry,
  GenerateProjectBriefRequest,
  StructuredProjectBrief,
} from '@briefready/shared-types';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import {
  BRIEF_SECTION_COUNT,
  DEFAULT_TECHNICAL_AREAS,
  DEPENDENCIES_NOTE,
  IMPLEMENTATION_PLAN_NOTE,
  NON_FUNCTIONAL_REQUIREMENT_TYPES,
} from './project-brief.types.js';

export interface NormalizedProjectBrief {
  briefId: string;
  sourceFingerprint: string;
  contextFingerprint: string;
  discoveryFingerprint: string;
  verificationFingerprint: string;
  refinementFingerprint: string;
  prioritisationFingerprint: string;
  overview: StructuredProjectBrief['overview'];
  executiveSummary: StructuredProjectBrief['executiveSummary'];
  businessObjectives: BriefBusinessObjective[];
  scope: BriefScopeSection;
  functionalRequirements: BriefRequirementEntry[];
  nonFunctionalRequirements: BriefRequirementEntry[];
  usersAndStakeholders: BriefStakeholderEntry[];
  userWorkflows: BriefWorkflowEntry[];
  technicalConsiderations: BriefTechnicalItem[];
  dependenciesAndConstraints: StructuredProjectBrief['dependenciesAndConstraints'];
  implementationPlan: StructuredProjectBrief['implementationPlan'];
  assumptionsAndDecisions: StructuredProjectBrief['assumptionsAndDecisions'];
  risksAndMitigations: BriefRiskEntry[];
  acceptanceCriteria: BriefAcceptanceCriterion[];
  summary: StructuredProjectBrief['summary'];
  warnings: string[];
  invalidReferencesRemoved: number;
  duplicatesRemoved: number;
}

const EXPLICIT_EXCLUSION_PATTERNS = [
  /\b(?:do\s+not\s+include|don't\s+include|exclude|excluding|out\s+of\s+scope|not\s+needed|no\s+need\s+for|without)\s+([^.;!\n]+)/gi,
];

function uniqueStrings(values: string[]): { items: string[]; removed: number } {
  const seen = new Set<string>();
  const items: string[] = [];
  let removed = 0;

  for (const raw of values) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      removed += 1;
      continue;
    }
    seen.add(key);
    items.push(trimmed);
  }

  return { items, removed };
}

function extractExplicitExclusions(originalRequest: string): Array<{ text: string; basis: string }> {
  const results: Array<{ text: string; basis: string }> = [];
  const seen = new Set<string>();

  for (const pattern of EXPLICIT_EXCLUSION_PATTERNS) {
    pattern.lastIndex = 0;
    let match = pattern.exec(originalRequest);
    while (match !== null) {
      const phrase = match[0].trim();
      const normalized = phrase.toLowerCase();
      if (phrase.length > 0 && !seen.has(normalized)) {
        seen.add(normalized);
        results.push({
          text: phrase,
          basis: `Explicitly stated exclusion in original client request: "${phrase}"`,
        });
      }
      match = pattern.exec(originalRequest);
    }
  }

  return results;
}

function computeBasisFromRequirements(
  entries: BriefRequirementEntry[],
): BriefTraceability['basis'] {
  if (entries.length === 0) return 'unknown';
  const hasExplicit = entries.some(
    (item) =>
      item.evidenceClassification === 'confirmed' || item.evidenceClassification === 'unclear',
  );
  const hasInferredOrMissing = entries.some(
    (item) =>
      item.evidenceClassification === 'inferred' || item.evidenceClassification === 'missing',
  );

  if (hasExplicit && hasInferredOrMissing) return 'mixed';
  if (hasExplicit) return 'explicit';
  if (hasInferredOrMissing) return 'inferred';
  return 'unknown';
}

function sanitizeRequirementIds(
  rawIds: string[],
  validIds: Set<string>,
): { valid: string[]; removed: number } {
  const seen = new Set<string>();
  const valid: string[] = [];
  let removed = 0;

  for (const id of rawIds) {
    const trimmed = id.trim();
    if (!trimmed) continue;
    if (!validIds.has(trimmed)) {
      removed += 1;
      continue;
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      valid.push(trimmed);
    }
  }

  return { valid, removed };
}

function detectExplicitTechnicalArea(
  area: string,
  input: GenerateProjectBriefRequest,
): BriefTechnicalItem | null {
  const lowerArea = area.toLowerCase();
  const candidates = input.discoveryData.discoveredRequirements.filter((req) => {
    const hay = `${req.title} ${req.description} ${req.category}`.toLowerCase();
    if (lowerArea.includes('stack') || lowerArea.includes('technology')) {
      return /\b(react|vue|angular|next\.?js|svelte|node\.?js|python|django|rails|wordpress|shopify|webflow|stack|framework)\b/.test(
        hay,
      );
    }
    if (lowerArea.includes('hosting') || lowerArea.includes('deploy')) {
      return /\b(host|hosting|vercel|netlify|cloudflare|aws|gcp|azure|deploy|deployment)\b/.test(
        hay,
      );
    }
    if (lowerArea.includes('database') || lowerArea.includes('storage')) {
      return /\b(database|postgres|mysql|mongo|sqlite|supabase|firebase|dynamodb|storage)\b/.test(
        hay,
      );
    }
    if (lowerArea.includes('auth') || lowerArea.includes('security')) {
      return /\b(auth|authentication|oauth|sso|login|encryption|ssl|tls|security)\b/.test(hay);
    }
    return false;
  });

  const explicit = candidates.find(
    (req) => req.status === 'confirmed' && req.basis === 'explicit' && req.evidence?.quote,
  );
  if (!explicit) return null;

  return {
    area,
    value: explicit.description,
    status: 'specified',
    basisNote: `Explicitly requested in client input (${explicit.id}: "${explicit.evidence?.quote}").`,
  };
}

export function normalizeProjectBriefOutput(
  raw: RawProjectBriefOutput,
  input: GenerateProjectBriefRequest,
): NormalizedProjectBrief {
  const warnings: string[] = [];
  let invalidReferencesRemoved = 0;
  let duplicatesRemoved = 0;

  const auditByReq = new Map(
    input.verificationReport.requirementAudits.map((audit) => [audit.requirementId, audit]),
  );
  const refinedByReq = new Map(
    input.refinementReport.refinedRequirements.map((ref) => [ref.originalRequirementId, ref]),
  );
  const priorityByReq = new Map(
    input.prioritisationReport.assessments.map((item) => [item.requirementId, item]),
  );
  const validRequirementIds = new Set(
    input.discoveryData.discoveredRequirements.map((req) => req.id),
  );

  // Deduplicate discovered requirements by ID defensively
  const seenReqIds = new Set<string>();
  const allEntries: BriefRequirementEntry[] = [];
  const functionalRequirements: BriefRequirementEntry[] = [];
  const nonFunctionalRequirements: BriefRequirementEntry[] = [];

  for (const req of input.discoveryData.discoveredRequirements) {
    if (seenReqIds.has(req.id)) {
      duplicatesRemoved += 1;
      continue;
    }
    seenReqIds.add(req.id);

    const audit = auditByReq.get(req.id);
    const refined = refinedByReq.get(req.id);
    const prio = priorityByReq.get(req.id);
    const approvalStatus =
      input.approvalOverrides?.[req.id] ??
      input.approvalOverrides?.[refined?.id ?? ''] ??
      'pending_review';

    const rawDeps = refined?.dependencies ?? req.dependencies;
    const sanitizedDeps = sanitizeRequirementIds(rawDeps, validRequirementIds);
    invalidReferencesRemoved += sanitizedDeps.removed;

    const acceptanceCriteria = (refined?.proposedAcceptanceCriteria ?? []).map((criterion) => ({
      statement: criterion.statement,
      status: criterion.status,
      // Enforce safety rule: proposed criteria always require client approval.
      requiresClientApproval:
        criterion.status === 'proposed' ? true : criterion.requiresClientApproval,
    }));

    const entry: BriefRequirementEntry = {
      requirementId: req.id,
      title: refined?.refinedTitle ?? req.title,
      description: refined?.refinedDescription ?? req.description,
      category: refined?.requirementCategory ?? req.category,
      priority: prio?.priority ?? 'medium',
      moscow: prio?.moscow ?? 'should_have',
      evidenceClassification: audit?.finalClassification ?? req.status,
      verificationStatus: audit?.verificationStatus ?? 'UNVERIFIED',
      approvalStatus,
      dependencies: sanitizedDeps.valid,
      acceptanceCriteria,
      evidenceIds: audit?.evidenceIds ?? refined?.evidenceIds ?? [],
      sourceIds: audit?.sourceIds ?? refined?.sourceIds ?? [],
    };

    allEntries.push(entry);

    const resolvedType = refined?.requirementType ?? req.requirementType;
    if (NON_FUNCTIONAL_REQUIREMENT_TYPES.has(resolvedType)) {
      nonFunctionalRequirements.push(entry);
    } else {
      functionalRequirements.push(entry);
    }
  }

  // Overview hydrated deterministically from Phase 3
  const overview: StructuredProjectBrief['overview'] = {
    projectName: input.projectContext.projectTitle,
    projectType: input.projectContext.projectType,
    domain: input.projectContext.domain,
    description:
      raw.overviewDescription.trim() ||
      input.projectContext.primaryObjective.description,
    primaryObjective: input.projectContext.primaryObjective.description,
    intendedOutcome: input.projectContext.primaryObjective.intendedOutcome,
    keyStakeholders: input.projectContext.stakeholders.map((s) => s.name),
    primaryUsers: input.projectContext.targetUsers.map((u) => u.name),
  };

  // Executive summary traceability hydrated from upstream
  const allEvidenceIds = uniqueStrings(allEntries.flatMap((e) => e.evidenceIds));
  const allSourceIds = uniqueStrings(allEntries.flatMap((e) => e.sourceIds));
  const keyCapabilitiesDedup = uniqueStrings(raw.keyCapabilities);
  duplicatesRemoved += keyCapabilitiesDedup.removed;

  const unresolvedDecisionCandidates = uniqueStrings([
    ...input.discoveryData.importantDecisions,
    ...(input.discoveryData.missingInformation ?? []).map((m) => m.topic),
    ...input.projectContext.unknowns.map((u) => u.topic),
  ]);
  duplicatesRemoved += unresolvedDecisionCandidates.removed;

  const executiveSummary: StructuredProjectBrief['executiveSummary'] = {
    title: `Executive Summary — ${input.projectContext.projectTitle}`,
    narrative:
      raw.executiveSummaryNarrative.trim() ||
      input.projectContext.primaryObjective.description,
    keyCapabilities: keyCapabilitiesDedup.items,
    importantUnresolvedDecisions: unresolvedDecisionCandidates.items,
    traceability: {
      requirementIds: allEntries.map((e) => e.requirementId),
      evidenceIds: allEvidenceIds.items,
      sourceIds: allSourceIds.items,
      basis: computeBasisFromRequirements(allEntries),
    },
  };

  // Business objectives — validate IDs and assign deterministic IDs
  const businessObjectives: BriefBusinessObjective[] = [];
  if (raw.businessObjectives.length > 0) {
    const seenTitles = new Set<string>();
    raw.businessObjectives.forEach((obj) => {
      const key = obj.title.trim().toLowerCase();
      if (!key || seenTitles.has(key)) {
        duplicatesRemoved += 1;
        return;
      }
      seenTitles.add(key);

      const refs = sanitizeRequirementIds(obj.relatedRequirementIds, validRequirementIds);
      invalidReferencesRemoved += refs.removed;

      const hasConfirmedRef = refs.valid.some((id) => {
        const entry = allEntries.find((e) => e.requirementId === id);
        return (
          entry?.evidenceClassification === 'confirmed' &&
          entry.verificationStatus === 'VERIFIED'
        );
      });

      businessObjectives.push({
        id: `OBJ-${String(businessObjectives.length + 1).padStart(3, '0')}`,
        title: obj.title.trim(),
        description: obj.description.trim(),
        businessValue: obj.businessValue.trim(),
        relatedRequirementIds: refs.valid,
        evidenceBasis: input.projectContext.primaryObjective.basis,
        reviewStatus: hasConfirmedRef ? 'confirmed' : 'needs_review',
      });
    });
  } else {
    businessObjectives.push({
      id: 'OBJ-001',
      title: 'Primary Project Objective',
      description: input.projectContext.primaryObjective.description,
      businessValue:
        input.projectContext.primaryObjective.intendedOutcome ??
        'Delivers the outcome described in the original client request.',
      relatedRequirementIds: allEntries
        .filter((e) => e.evidenceClassification === 'confirmed')
        .map((e) => e.requirementId),
      evidenceBasis: input.projectContext.primaryObjective.basis,
      reviewStatus:
        input.projectContext.primaryObjective.basis === 'explicit'
          ? 'confirmed'
          : 'needs_review',
    });
  }

  // Scope reconciliation — missing requirements NEVER become out-of-scope exclusions!
  const inScope = allEntries
    .filter(
      (entry) =>
        (entry.evidenceClassification === 'confirmed' ||
          entry.evidenceClassification === 'unclear') &&
        entry.verificationStatus !== 'INVALID',
    )
    .map((entry) => ({
      text: `${entry.title}${entry.evidenceClassification === 'unclear' ? ' (clarification needed)' : ''}`,
      requirementIds: [entry.requirementId],
    }));

  const outOfScope = extractExplicitExclusions(input.originalRequest);

  const notYetDecidedFromReqs = allEntries
    .filter(
      (entry) =>
        entry.evidenceClassification === 'missing' ||
        entry.evidenceClassification === 'inferred' ||
        entry.verificationStatus === 'INVALID',
    )
    .map((entry) => ({
      text: `${entry.title} (${entry.evidenceClassification})`,
      requirementIds: [entry.requirementId],
    }));

  const notSpecifiedItems = (input.discoveryData.projectScope?.potentiallyOutOfScope ?? []).map(
    (item) => ({
      text: `${item} (not specified in original request — confirm before excluding)`,
      requirementIds: [] as string[],
    }),
  );

  const scope: BriefScopeSection = {
    inScope,
    outOfScope,
    notYetDecided: [...notYetDecidedFromReqs, ...notSpecifiedItems],
  };

  // Users and stakeholders hydrated strictly from Phase 3
  const usersAndStakeholders: BriefStakeholderEntry[] = [
    ...input.projectContext.targetUsers.map((user) => ({
      name: user.name,
      roleType: 'primary_user' as const,
      responsibilities:
        user.description ?? 'Primary end user of the requested solution.',
      basis: user.basis,
      evidence: user.evidence,
    })),
    ...input.projectContext.secondaryUsers.map((user) => ({
      name: user.name,
      roleType: 'secondary_user' as const,
      responsibilities:
        user.description ?? 'Secondary user interacting with supporting workflows.',
      basis: user.basis,
      evidence: user.evidence,
    })),
    ...input.projectContext.stakeholders.map((stakeholder) => ({
      name: stakeholder.name,
      roleType: 'stakeholder' as const,
      responsibilities:
        stakeholder.description ?? 'Project stakeholder involved in review or delivery.',
      basis: stakeholder.basis,
      evidence: stakeholder.evidence,
    })),
  ];

  // Workflows hydrated from Phase 3, enriched with validated AI narratives
  const narrativeByName = new Map(
    raw.workflowNarratives.map((item) => [item.name.trim().toLowerCase(), item]),
  );

  const userWorkflows: BriefWorkflowEntry[] = input.projectContext.primaryWorkflows.map(
    (workflow) => {
      const narrative = narrativeByName.get(workflow.name.trim().toLowerCase());
      const refs = sanitizeRequirementIds(
        narrative?.relatedRequirementIds ?? [],
        validRequirementIds,
      );
      invalidReferencesRemoved += refs.removed;

      return {
        name: workflow.name,
        actor: workflow.actors.join(', ') || 'Primary user',
        purpose: workflow.description,
        preconditions: narrative?.preconditions ?? null,
        mainSteps: narrative?.mainSteps ?? [],
        expectedOutcome: workflow.output,
        relatedRequirementIds: refs.valid,
        unresolvedDecisions: narrative?.unresolvedDecisions ?? [],
        basis: workflow.basis,
      };
    },
  );

  // Technical considerations — explicitly undecided when not specified; AI items are recommendations only
  const technicalConsiderations: BriefTechnicalItem[] = DEFAULT_TECHNICAL_AREAS.map((area) => {
    const detected = detectExplicitTechnicalArea(area, input);
    if (detected) return detected;
    return {
      area,
      value: 'Undecided — not specified in original client request.',
      status: 'undecided' as const,
      basisNote: 'Requires confirmation with client or engineering team before architecture sign-off.',
    };
  });

  const existingAreas = new Set(technicalConsiderations.map((t) => t.area.toLowerCase()));
  for (const rec of raw.technicalRecommendations) {
    const areaKey = rec.area.trim().toLowerCase();
    if (!areaKey) continue;
    if (existingAreas.has(areaKey)) {
      technicalConsiderations.push({
        area: `${rec.area.trim()} (Recommendation)`,
        value: rec.recommendation.trim(),
        status: 'recommendation',
        basisNote: 'Non-binding AI suggestion — not a confirmed client requirement.',
      });
    } else {
      existingAreas.add(areaKey);
      technicalConsiderations.push({
        area: rec.area.trim(),
        value: rec.recommendation.trim(),
        status: 'recommendation',
        basisNote: 'Non-binding AI suggestion — not a confirmed client requirement.',
      });
    }
  }

  // Dependencies and constraints hydrated strictly from Phase 7 and Phase 4
  const dependencies: BriefDependencyEntry[] = [];
  const seenDepKeys = new Set<string>();
  for (const edge of input.prioritisationReport.dependencyGraph.edges) {
    if (!validRequirementIds.has(edge.sourceId) || !validRequirementIds.has(edge.targetId)) {
      invalidReferencesRemoved += 1;
      continue;
    }
    const key = `${edge.sourceId}->${edge.targetId}:${edge.relationshipType}`;
    if (seenDepKeys.has(key)) {
      duplicatesRemoved += 1;
      continue;
    }
    seenDepKeys.add(key);

    dependencies.push({
      id: edge.id,
      sourceId: edge.sourceId,
      targetId: edge.targetId,
      relationshipType: edge.relationshipType,
      origin: edge.origin,
      explanation: edge.explanation,
    });
  }

  const constraints = uniqueStrings(
    (input.discoveryData.risksAndConstraints ?? [])
      .filter((item) => item.kind === 'constraint')
      .map((item) => `${item.title}: ${item.description}`),
  );
  duplicatesRemoved += constraints.removed;

  // Implementation plan hydrated strictly from Phase 7
  const stages: BriefImplementationStage[] =
    input.prioritisationReport.implementationSequence.stages.map((stage) => {
      const stageReqIds = stage.items.map((item) => item.requirementId);
      const prerequisites = uniqueStrings(stage.items.flatMap((item) => item.prerequisites)).items;
      const blockers = stage.items
        .filter((item) => item.isBlocked)
        .map((item) => item.requirementId);
      const clarificationsRequired = stage.items
        .filter((item) => item.clarificationRequired)
        .map((item) => item.requirementId);

      return {
        order: stage.order,
        stageName: stage.stageName,
        objective: stage.description,
        requirementIds: stageReqIds,
        prerequisites,
        blockers,
        clarificationsRequired,
      };
    });

  // Assumptions and decisions — strictly separated categories
  const confirmedInformation = allEntries
    .filter(
      (e) =>
        e.evidenceClassification === 'confirmed' && e.verificationStatus === 'VERIFIED',
    )
    .map((e) => `${e.requirementId}: ${e.title}`);

  const inferredAssumptions = allEntries
    .filter((e) => e.evidenceClassification === 'inferred')
    .map((e) => `${e.requirementId}: ${e.title}`);

  const unresolvedDecisions = uniqueStrings([
    ...allEntries
      .filter(
        (e) =>
          e.evidenceClassification === 'missing' ||
          e.evidenceClassification === 'unclear',
      )
      .map((e) => `${e.requirementId}: ${e.title} (${e.evidenceClassification})`),
    ...input.discoveryData.importantDecisions,
    ...(input.discoveryData.missingInformation ?? []).map(
      (item) => `${item.topic}: ${item.clarificationQuestion}`,
    ),
  ]);
  duplicatesRemoved += unresolvedDecisions.removed;

  const recommendations = uniqueStrings(raw.recommendations);
  duplicatesRemoved += recommendations.removed;

  // Risks hydrated strictly from Phase 4
  const risksAndMitigations: BriefRiskEntry[] = (input.discoveryData.risksAndConstraints ?? [])
    .filter((item) => item.kind === 'risk')
    .map((risk) => ({
      id: risk.id,
      title: risk.title,
      description: risk.description,
      severity: risk.severity,
      mitigationSuggestion: risk.mitigationSuggestion,
      relatedRequirementIds: [],
      evidenceBasis: risk.basis,
      reviewStatus: 'needs_review',
    }));

  // Acceptance criteria hydrated strictly from Phase 6
  const acceptanceCriteria: BriefAcceptanceCriterion[] = [];
  for (const ref of input.refinementReport.refinedRequirements) {
    for (const criterion of ref.proposedAcceptanceCriteria) {
      acceptanceCriteria.push({
        id: criterion.id,
        requirementId: ref.originalRequirementId,
        description: criterion.statement,
        status: criterion.status,
        requiresClientApproval:
          criterion.status === 'proposed' ? true : criterion.requiresClientApproval,
        basisNote: criterion.basisNote,
      });
    }
  }

  // Warnings
  if (invalidReferencesRemoved > 0) {
    warnings.push(
      `Removed ${invalidReferencesRemoved} invalid requirement reference${invalidReferencesRemoved === 1 ? '' : 's'} generated by the AI synthesis.`,
    );
  }
  if (duplicatesRemoved > 0) {
    warnings.push(
      `Deduplicated ${duplicatesRemoved} repeated item${duplicatesRemoved === 1 ? '' : 's'} while assembling the brief.`,
    );
  }
  if (outOfScope.length === 0 && notYetDecidedFromReqs.length > 0) {
    warnings.push(
      'No explicit exclusions were stated in the original request; missing and inferred items are listed under "Not Yet Decided" rather than excluded from scope.',
    );
  }
  if (input.prioritisationReport.dependencyGraph.cycles.length > 0) {
    warnings.push(
      `Phase 7 detected ${input.prioritisationReport.dependencyGraph.cycles.length} circular dependency group(s); resolve before finalising the implementation plan.`,
    );
  }

  // Compute all 6 deterministic fingerprints for stale detection
  const sourceFingerprint = computeSourceFingerprint(input.originalRequest);
  const contextFingerprint = computeSourceFingerprint(JSON.stringify(input.projectContext));
  const discoveryFingerprint = computeSourceFingerprint(JSON.stringify(input.discoveryData));
  const verificationFingerprint = computeSourceFingerprint(
    JSON.stringify(input.verificationReport),
  );
  const refinementFingerprint = computeSourceFingerprint(
    JSON.stringify(input.refinementReport),
  );
  const prioritisationFingerprint = computeSourceFingerprint(
    JSON.stringify(input.prioritisationReport),
  );

  const briefId = `BRIEF-${sourceFingerprint.slice(0, 8).toUpperCase()}`;

  const criticalAndHighCount = allEntries.filter(
    (entry) => entry.priority === 'critical' || entry.priority === 'high',
  ).length;
  const itemsRequiringApproval =
    allEntries.filter((entry) => entry.approvalStatus === 'pending_review').length +
    acceptanceCriteria.filter((criterion) => criterion.requiresClientApproval).length;

  return {
    briefId,
    sourceFingerprint,
    contextFingerprint,
    discoveryFingerprint,
    verificationFingerprint,
    refinementFingerprint,
    prioritisationFingerprint,
    overview,
    executiveSummary,
    businessObjectives,
    scope,
    functionalRequirements,
    nonFunctionalRequirements,
    usersAndStakeholders,
    userWorkflows,
    technicalConsiderations,
    dependenciesAndConstraints: {
      dependencies,
      constraints: constraints.items,
      note: DEPENDENCIES_NOTE,
    },
    implementationPlan: {
      stages,
      note: IMPLEMENTATION_PLAN_NOTE,
    },
    assumptionsAndDecisions: {
      confirmedInformation,
      inferredAssumptions,
      unresolvedDecisions: unresolvedDecisions.items,
      recommendations: recommendations.items,
    },
    risksAndMitigations,
    acceptanceCriteria,
    summary: {
      sectionCount: BRIEF_SECTION_COUNT,
      totalRequirements: allEntries.length,
      criticalAndHighCount,
      unresolvedDecisionsCount: unresolvedDecisionCandidates.items.length,
      itemsRequiringApproval,
    },
    warnings,
    invalidReferencesRemoved,
    duplicatesRemoved,
  };
}
