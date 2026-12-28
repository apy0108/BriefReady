import type { RawPrioritisationOutput } from '@briefready/schemas';
import type {
  BlockedRequirement,
  DependencyGraph,
  DependencyGraphNode,
  DependencyRelationship,
  DependencyValidationIssue,
  ImplementationSequence,
  ImplementationSequenceItem,
  ImplementationStage,
  IndependentRequirement,
  PrioritisationSummary,
  PrioritiseRequirementsRequest,
  PriorityAssessment,
  PriorityDimension,
} from '@briefready/shared-types';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import {
  mapScoreToPriority,
  PRIORITY_RANK,
  PRIORITY_WEIGHTS,
} from './requirement-prioritisation.types.js';

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function calculateWeightedPriorityScore(dimensions: {
  businessValue: PriorityDimension;
  userImpact: PriorityDimension;
  risk: PriorityDimension;
  urgency: PriorityDimension;
}): { score: number | null; breakdown: string } {
  const entries: Array<{ key: string; weight: number; score: number | null }> = [
    { key: 'BV', weight: PRIORITY_WEIGHTS.businessValue, score: dimensions.businessValue.score },
    { key: 'UI', weight: PRIORITY_WEIGHTS.userImpact, score: dimensions.userImpact.score },
    { key: 'R', weight: PRIORITY_WEIGHTS.risk, score: dimensions.risk.score },
    { key: 'U', weight: PRIORITY_WEIGHTS.urgency, score: dimensions.urgency.score },
  ];

  const assessable = entries.filter((e): e is { key: string; weight: number; score: number } =>
    e.score !== null && e.score >= 1 && e.score <= 5,
  );

  if (assessable.length === 0) {
    return {
      score: null,
      breakdown: 'Not assessable — insufficient information across all four scoring dimensions.',
    };
  }

  const totalWeight = assessable.reduce((sum, e) => sum + e.weight, 0);
  const rawScore = assessable.reduce((sum, e) => sum + e.score * (e.weight / totalWeight), 0);
  const rounded = Math.round(rawScore * 100) / 100;

  const parts = entries.map((e) =>
    e.score === null ? `${e.key}: N/A` : `${e.key}: ${e.score}×${Math.round((e.weight / totalWeight) * 100)}%`,
  );
  return {
    score: rounded,
    breakdown: `Weighted score ${rounded.toFixed(2)}/5 (${parts.join(', ')}) — AI-assisted estimate.`,
  };
}

/**
 * Deterministic DFS cycle detection returning unique cycles without deleting edges.
 */
function detectCycles(nodeIds: string[], adj: Map<string, string[]>): string[][] {
  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done
  const stack: string[] = [];
  const cycles: string[][] = [];
  const seenKeys = new Set<string>();

  const dfs = (nodeId: string) => {
    state.set(nodeId, 1);
    stack.push(nodeId);

    for (const next of adj.get(nodeId) ?? []) {
      const nextState = state.get(next) ?? 0;
      if (nextState === 0) {
        dfs(next);
      } else if (nextState === 1) {
        const startIdx = stack.indexOf(next);
        if (startIdx !== -1) {
          const cycle = stack.slice(startIdx);
          const minNode = [...cycle].sort()[0]!;
          const rotIdx = cycle.indexOf(minNode);
          const canonical = [...cycle.slice(rotIdx), ...cycle.slice(0, rotIdx)];
          const key = canonical.join('->');
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            cycles.push(canonical);
          }
        }
      }
    }

    stack.pop();
    state.set(nodeId, 2);
  };

  for (const id of nodeIds) {
    if ((state.get(id) ?? 0) === 0) {
      dfs(id);
    }
  }

  return cycles;
}

export interface NormalizePrioritisationResult {
  assessments: PriorityAssessment[];
  dependencyGraph: DependencyGraph;
  implementationSequence: ImplementationSequence;
  blockedRequirements: BlockedRequirement[];
  independentRequirements: IndependentRequirement[];
  summary: PrioritisationSummary;
  warnings: string[];
  invalidIdsRemoved: number;
  duplicatesRemoved: number;
  sourceFingerprint: string;
  verificationFingerprint: string;
  refinementFingerprint: string;
}

export function normalizePrioritisationOutput(
  raw: RawPrioritisationOutput,
  input: PrioritiseRequirementsRequest,
): NormalizePrioritisationResult {
  const warnings: string[] = [];
  let invalidIdsRemoved = 0;
  let duplicatesRemoved = 0;

  const discoveredReqs = input.discoveryData.discoveredRequirements;
  const reqById = new Map(discoveredReqs.map((r) => [r.id, r]));
  const auditById = new Map(
    input.verificationReport.requirementAudits.map((a) => [a.requirementId, a]),
  );
  const refinedById = new Map(
    input.refinementReport.refinedRequirements.map((r) => [r.originalRequirementId, r]),
  );

  // 1. Validate & deduplicate dependency relationships deterministically.
  const validationIssues: DependencyValidationIssue[] = [];
  let issueIdx = 0;
  const addValidationIssue = (
    params: Omit<DependencyValidationIssue, 'id'>,
  ): void => {
    issueIdx += 1;
    validationIssues.push({
      id: `DVI-${String(issueIdx).padStart(3, '0')}`,
      ...params,
    });
  };

  const rawEdgeCandidates: Array<{
    sourceId: string;
    targetId: string;
    relationshipType: DependencyRelationship['relationshipType'];
    explanation: string;
    evidenceBasis: string;
    confidence: DependencyRelationship['confidence'];
    origin: DependencyRelationship['origin'];
  }> = [
    ...raw.dependencies,
    // Ensure Phase 4 validated dependency insights are never dropped.
    ...input.discoveryData.dependencyInsights.map((di) => ({
      sourceId: di.fromId,
      targetId: di.toId,
      relationshipType: di.relationshipType ?? ('depends_on' as const),
      explanation: di.relationship,
      evidenceBasis: 'Carried forward from Phase 4 discovery insights.',
      confidence: di.isSuggested ? ('medium' as const) : ('high' as const),
      origin: di.isSuggested ? ('suggested' as const) : ('explicit' as const),
    })),
  ];

  const edgeMap = new Map<string, DependencyRelationship>();
  for (const cand of rawEdgeCandidates) {
    if (!reqById.has(cand.sourceId) || !reqById.has(cand.targetId)) {
      invalidIdsRemoved += 1;
      addValidationIssue({
        issueType: 'INVALID_REQUIREMENT_REFERENCE',
        severity: 'high',
        affectedRequirementIds: [cand.sourceId, cand.targetId],
        message: `Dependency "${cand.sourceId} → ${cand.targetId}" references a nonexistent requirement ID.`,
        recommendedAction: 'Remove or remap the invalid requirement reference.',
      });
      continue;
    }

    if (cand.sourceId === cand.targetId) {
      invalidIdsRemoved += 1;
      addValidationIssue({
        issueType: 'SELF_DEPENDENCY',
        severity: 'high',
        affectedRequirementIds: [cand.sourceId],
        message: `Requirement "${cand.sourceId}" cannot depend on itself.`,
        recommendedAction: 'Remove the self-referencing dependency edge.',
      });
      continue;
    }

    const edgeKey = `${cand.sourceId}::${cand.targetId}::${cand.relationshipType}`;
    if (edgeMap.has(edgeKey)) {
      duplicatesRemoved += 1;
      continue;
    }

    const srcAudit = auditById.get(cand.sourceId);
    const tgtAudit = auditById.get(cand.targetId);
    if (
      srcAudit?.verificationStatus === 'INVALID' ||
      tgtAudit?.verificationStatus === 'INVALID'
    ) {
      addValidationIssue({
        issueType: 'STALE_OR_INVALID_REQUIREMENT',
        severity: 'medium',
        affectedRequirementIds: [cand.sourceId, cand.targetId],
        message: `Dependency "${cand.sourceId} → ${cand.targetId}" involves a requirement with INVALID evidence verification.`,
        recommendedAction: 'Resolve Phase 5 verification issues before confirming this link.',
      });
    }

    const isSuggested = cand.origin !== 'explicit';
    edgeMap.set(edgeKey, {
      id: `DEP-${String(edgeMap.size + 1).padStart(3, '0')}`,
      sourceId: cand.sourceId,
      targetId: cand.targetId,
      relationshipType: cand.relationshipType,
      explanation: normalizeText(cand.explanation),
      evidenceBasis: normalizeText(cand.evidenceBasis),
      confidence: cand.confidence,
      origin: isSuggested ? 'suggested' : 'explicit',
      requiresHumanConfirmation: isSuggested,
    });
  }

  const edges = Array.from(edgeMap.values());

  // 2. Detect contradictory relationships (e.g., same pair has depends_on + conflicts_with).
  const pairTypes = new Map<string, Set<string>>();
  for (const edge of edges) {
    const key =
      edge.sourceId < edge.targetId
        ? `${edge.sourceId}::${edge.targetId}`
        : `${edge.targetId}::${edge.sourceId}`;
    const set = pairTypes.get(key) ?? new Set<string>();
    set.add(edge.relationshipType);
    pairTypes.set(key, set);
  }
  for (const [pairKey, types] of pairTypes.entries()) {
    if (types.has('conflicts_with') && (types.has('depends_on') || types.has('requires') || types.has('supports'))) {
      const [idA, idB] = pairKey.split('::');
      addValidationIssue({
        issueType: 'CONTRADICTORY_RELATIONSHIP',
        severity: 'high',
        affectedRequirementIds: [idA!, idB!],
        message: `Requirements ${idA} and ${idB} have contradictory relationships (${Array.from(types).join(', ')}).`,
        recommendedAction: 'Review both relationships and clarify with the client.',
      });
    }
  }

  // 3. Build directional prerequisite adjacency (edge: prerequisite -> dependent) for DFS & topological sort.
  //    For `A depends_on B` / `A requires B`: B must finish before A.
  //    For `A blocks B`: A must finish before B.
  const prereqAdj = new Map<string, string[]>(); // source must come before target
  const prereqsOf = new Map<string, Set<string>>(); // node -> prerequisite node IDs
  const enablesOf = new Map<string, Set<string>>(); // node -> dependent node IDs
  const nodeIds = discoveredReqs.map((r) => r.id);

  for (const id of nodeIds) {
    prereqAdj.set(id, []);
    prereqsOf.set(id, new Set());
    enablesOf.set(id, new Set());
  }

  const addOrderEdge = (prereq: string, dependent: string) => {
    const set = prereqsOf.get(dependent);
    if (set && !set.has(prereq)) {
      set.add(prereq);
      enablesOf.get(prereq)?.add(dependent);
      prereqAdj.get(prereq)?.push(dependent);
    }
  };

  for (const edge of edges) {
    if (edge.relationshipType === 'depends_on' || edge.relationshipType === 'requires') {
      addOrderEdge(edge.targetId, edge.sourceId);
    } else if (edge.relationshipType === 'blocks') {
      addOrderEdge(edge.sourceId, edge.targetId);
    }
  }

  // 4. Deterministic cycle detection — flag cycles, NEVER silently delete edges!
  const cycles = detectCycles(nodeIds, prereqAdj);
  const inCycleSet = new Set<string>();
  for (const cycle of cycles) {
    for (const id of cycle) inCycleSet.add(id);
    addValidationIssue({
      issueType: 'CIRCULAR_DEPENDENCY',
      severity: 'critical',
      affectedRequirementIds: cycle,
      message: `Circular dependency detected: ${cycle.join(' → ')} → ${cycle[0]}.`,
      recommendedAction: 'Break the cycle via human review before finalizing the implementation sequence.',
    });
  }

  // 5. Build deterministic PriorityAssessments using central weights & thresholds.
  const rawAssessmentById = new Map(raw.assessments.map((a) => [a.requirementId, a]));
  const assessments: PriorityAssessment[] = discoveredReqs.map((req) => {
    const rawA = rawAssessmentById.get(req.id);
    const refined = refinedById.get(req.id);
    const audit = auditById.get(req.id);
    const evidenceConfidence = audit?.verificationStatus ?? 'UNVERIFIED';
    const title = refined?.refinedTitle ?? req.title;

    const businessValue: PriorityDimension = rawA?.businessValue ?? {
      score: null,
      explanation: 'Not assessed in AI output.',
    };
    const userImpact: PriorityDimension = rawA?.userImpact ?? {
      score: null,
      explanation: 'Not assessed in AI output.',
    };
    const risk: PriorityDimension = rawA?.risk ?? {
      score: null,
      explanation: 'Not assessed in AI output.',
    };
    const urgency: PriorityDimension = rawA?.urgency ?? {
      score: null,
      explanation: 'Not assessed in AI output.',
    };

    const { score: priorityScore, breakdown: scoreBreakdown } = calculateWeightedPriorityScore({
      businessValue,
      userImpact,
      risk,
      urgency,
    });
    const priority = mapScoreToPriority(priorityScore);
    const prereqs = prereqsOf.get(req.id) ?? new Set();
    const isBlocked =
      inCycleSet.has(req.id) ||
      Array.from(prereqs).some((pid) => {
        const pAudit = auditById.get(pid);
        return (
          pAudit?.verificationStatus === 'INVALID' ||
          pAudit?.finalClassification === 'missing'
        );
      });
    const isIndependent =
      prereqs.size === 0 &&
      !inCycleSet.has(req.id) &&
      !edges.some((e) => e.relationshipType === 'conflicts_with' && (e.sourceId === req.id || e.targetId === req.id));

    return {
      requirementId: req.id,
      title,
      businessValue,
      userImpact,
      risk,
      urgency,
      effort: rawA?.effort ?? 'unknown',
      effortExplanation: rawA?.effortExplanation
        ? normalizeText(rawA.effortExplanation)
        : 'Effort not yet estimated.',
      priorityScore,
      scoreBreakdown,
      priority,
      priorityRationale: rawA?.priorityRationale
        ? normalizeText(rawA.priorityRationale)
        : 'Derived deterministically from weighted dimensions.',
      moscow: rawA?.moscow ?? 'could_have',
      moscowRationale: rawA?.moscowRationale
        ? normalizeText(rawA.moscowRationale)
        : 'Needs human review to confirm MoSCoW placement.',
      evidenceConfidence,
      clarificationRequired:
        Boolean(refined?.clarificationNeeded) ||
        req.decisionNeeded ||
        evidenceConfidence !== 'VERIFIED',
      recommendedStage: rawA?.recommendedStage
        ? normalizeText(rawA.recommendedStage)
        : 'Core Functionality',
      stageRationale: rawA?.stageRationale
        ? normalizeText(rawA.stageRationale)
        : 'Ordered by validated dependencies and priority.',
      isBlocked,
      isIndependent,
    };
  });

  const assessmentById = new Map(assessments.map((a) => [a.requirementId, a]));

  // 6. Build DependencyGraph nodes.
  const nodes: DependencyGraphNode[] = assessments.map((a) => ({
    requirementId: a.requirementId,
    title: a.title,
    priority: a.priority,
    evidenceConfidence: a.evidenceConfidence,
    isBlocked: a.isBlocked,
    isIndependent: a.isIndependent,
    inCycle: inCycleSet.has(a.requirementId),
    incomingCount: prereqsOf.get(a.requirementId)?.size ?? 0,
    outgoingCount: enablesOf.get(a.requirementId)?.size ?? 0,
  }));

  // 7. Blocked & Independent dedicated lists.
  const blockedRequirements: BlockedRequirement[] = assessments
    .filter((a) => a.isBlocked)
    .map((a) => {
      const blockingIds = inCycleSet.has(a.requirementId)
        ? Array.from(prereqsOf.get(a.requirementId) ?? [])
        : Array.from(prereqsOf.get(a.requirementId) ?? []).filter((pid) => {
            const pAudit = auditById.get(pid);
            return (
              pAudit?.verificationStatus === 'INVALID' ||
              pAudit?.finalClassification === 'missing'
            );
          });
      return {
        requirementId: a.requirementId,
        title: a.title,
        blockingRequirementIds: blockingIds,
        reason: inCycleSet.has(a.requirementId)
          ? 'Participates in a circular dependency cycle requiring human resolution.'
          : 'Blocked by prerequisite requirement(s) that are missing or failed evidence verification.',
        suggestedResolution: inCycleSet.has(a.requirementId)
          ? 'Break the cycle by confirming which requirement must be delivered first.'
          : 'Clarify the prerequisite requirement(s) with the client before starting implementation.',
      };
    });

  const independentRequirements: IndependentRequirement[] = assessments
    .filter((a) => a.isIndependent)
    .map((a) => ({
      requirementId: a.requirementId,
      title: a.title,
      reason: 'No incoming blocking dependencies or conflicts; can proceed independently or in parallel.',
    }));

  // 8. Topological implementation sequence (Kahn's algorithm ordered by priority + score + ID).
  const inDegree = new Map<string, number>();
  for (const id of nodeIds) {
    inDegree.set(id, prereqsOf.get(id)?.size ?? 0);
  }
  const sortReady = (ids: string[]) =>
    ids.sort((idA, idB) => {
      const a = assessmentById.get(idA)!;
      const b = assessmentById.get(idB)!;
      const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      if (pDiff !== 0) return pDiff;
      const sDiff = (b.priorityScore ?? 0) - (a.priorityScore ?? 0);
      if (sDiff !== 0) return sDiff;
      return idA.localeCompare(idB);
    });

  const ready = sortReady(nodeIds.filter((id) => (inDegree.get(id) ?? 0) === 0));
  const orderedIds: string[] = [];

  while (ready.length > 0) {
    const current = ready.shift()!;
    orderedIds.push(current);
    const newlyReady: string[] = [];
    for (const dependent of enablesOf.get(current) ?? []) {
      const nextDeg = (inDegree.get(dependent) ?? 1) - 1;
      inDegree.set(dependent, nextDeg);
      if (nextDeg === 0) newlyReady.push(dependent);
    }
    if (newlyReady.length > 0) {
      ready.push(...newlyReady);
      sortReady(ready);
    }
  }

  // Append any cyclic/unscheduled nodes visibly (never silently dropped!).
  for (const id of sortReady(nodeIds.filter((nid) => !orderedIds.includes(nid)))) {
    orderedIds.push(id);
  }

  const stageBuckets = new Map<string, ImplementationSequenceItem[]>();
  const stageOrder: string[] = [];
  for (const id of orderedIds) {
    const a = assessmentById.get(id)!;
    if (!stageBuckets.has(a.recommendedStage)) {
      stageBuckets.set(a.recommendedStage, []);
      stageOrder.push(a.recommendedStage);
    }
    stageBuckets.get(a.recommendedStage)!.push({
      requirementId: a.requirementId,
      title: a.title,
      priority: a.priority,
      effort: a.effort,
      stageName: a.recommendedStage,
      reason: a.stageRationale,
      prerequisites: Array.from(prereqsOf.get(id) ?? []),
      enables: Array.from(enablesOf.get(id) ?? []),
      isBlocked: a.isBlocked,
      clarificationRequired: a.clarificationRequired,
    });
  }

  const stages: ImplementationStage[] = stageOrder.map((stageName, idx) => ({
    order: idx + 1,
    stageName,
    description: `Dynamic implementation stage grouping ${stageBuckets.get(stageName)!.length} requirement(s).`,
    items: stageBuckets.get(stageName)!,
  }));

  if (cycles.length > 0) {
    warnings.push(
      `Detected ${cycles.length} circular dependency cycle(s). Cycles were preserved and flagged for human resolution.`,
    );
  }

  const summary: PrioritisationSummary = {
    totalRequirements: assessments.length,
    critical: assessments.filter((a) => a.priority === 'critical').length,
    high: assessments.filter((a) => a.priority === 'high').length,
    medium: assessments.filter((a) => a.priority === 'medium').length,
    low: assessments.filter((a) => a.priority === 'low').length,
    deferred: assessments.filter((a) => a.priority === 'deferred').length,
    needsReview: assessments.filter((a) => a.clarificationRequired).length,
    blocked: blockedRequirements.length,
    independent: independentRequirements.length,
    cyclesDetected: cycles.length,
    validationIssues: validationIssues.length,
  };

  return {
    assessments,
    dependencyGraph: { nodes, edges, cycles, validationIssues },
    implementationSequence: {
      stages,
      orderedRequirementIds: orderedIds,
      note: 'Recommended sequence only — not a guaranteed schedule. No dates, durations, or assignments are invented.',
    },
    blockedRequirements,
    independentRequirements,
    summary,
    warnings,
    invalidIdsRemoved,
    duplicatesRemoved,
    sourceFingerprint: computeSourceFingerprint(input.originalRequest),
    verificationFingerprint: input.verificationReport.sourceFingerprint,
    refinementFingerprint: computeSourceFingerprint(
      `${input.refinementReport.sourceFingerprint}:${input.refinementReport.summary.totalAssessed}:${input.refinementReport.meta.refinedAt}`,
    ),
  };
}
