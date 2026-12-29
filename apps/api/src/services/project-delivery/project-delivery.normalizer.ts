import type { RawProjectDeliveryOutput } from '@briefready/schemas';
import type {
  ClientClarificationQuestion,
  DefinitionOfDoneEntry,
  DeliverableClassification,
  DeliverableCompletionCondition,
  DeliveryTraceabilityRow,
  DuplicateDeliverableCandidate,
  DuplicateQuestionCandidate,
  EvidenceVerificationStatus,
  GenerateProjectDeliveryRequest,
  ProjectDeliverable,
  ProjectDeliveryReport,
  RequirementPriority,
} from '@briefready/shared-types';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import {
  EVIDENCE_STATUS_RANK,
  PRIORITY_RANK,
  QUESTION_STOPWORDS,
  QUESTION_SYNONYMS,
} from './project-delivery.types.js';

export interface NormalizedProjectDelivery {
  deliveryId: string;
  sourceFingerprint: string;
  contextFingerprint: string;
  discoveryFingerprint: string;
  verificationFingerprint: string;
  refinementFingerprint: string;
  prioritisationFingerprint: string;
  briefFingerprint: string;
  deliverables: ProjectDeliverable[];
  duplicateDeliverables: DuplicateDeliverableCandidate[];
  questions: ClientClarificationQuestion[];
  duplicateQuestions: DuplicateQuestionCandidate[];
  definitionOfDone: DefinitionOfDoneEntry[];
  traceability: DeliveryTraceabilityRow[];
  summary: ProjectDeliveryReport['summary'];
  warnings: string[];
  invalidReferencesRemoved: number;
  duplicatesFlagged: number;
}

function sanitizeIds(
  ids: string[],
  valid: Set<string>,
): { validIds: string[]; removed: number } {
  const seen = new Set<string>();
  const validIds: string[] = [];
  let removed = 0;

  for (const raw of ids) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (!valid.has(trimmed)) {
      removed += 1;
      continue;
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      validIds.push(trimmed);
    }
  }
  return { validIds, removed };
}

function tokenizeSemantic(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !QUESTION_STOPWORDS.has(w));

  const tokens = new Set<string>();
  for (const word of words) {
    const mapped = word in QUESTION_SYNONYMS ? QUESTION_SYNONYMS[word]! : word;
    if (mapped.length > 2) {
      tokens.add(mapped);
    }
  }
  return tokens;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function pickHighestPriority(
  reqIds: string[],
  priorityByReq: Map<string, RequirementPriority>,
): RequirementPriority {
  if (reqIds.length === 0) return 'medium';
  let best: RequirementPriority = 'deferred';
  let matched = false;
  for (const id of reqIds) {
    const p = priorityByReq.get(id);
    if (p && PRIORITY_RANK[p] > PRIORITY_RANK[best]) {
      best = p;
      matched = true;
    }
  }
  return matched ? best : 'medium';
}

function pickWorstEvidenceStatus(
  reqIds: string[],
  evidenceStatusByReq: Map<string, EvidenceVerificationStatus>,
): EvidenceVerificationStatus {
  if (reqIds.length === 0) return 'UNVERIFIED';
  let worst: EvidenceVerificationStatus = 'VERIFIED';
  let found = false;
  for (const id of reqIds) {
    const status = evidenceStatusByReq.get(id);
    if (!status) continue;
    found = true;
    if (EVIDENCE_STATUS_RANK[status] < EVIDENCE_STATUS_RANK[worst]) {
      worst = status;
    }
  }
  return found ? worst : 'UNVERIFIED';
}

function matchesExplicitExclusion(title: string, exclusions: string[]): boolean {
  const titleTokens = tokenizeSemantic(title);
  if (titleTokens.size === 0 || exclusions.length === 0) return false;
  return exclusions.some((excl) => {
    const exclTokens = tokenizeSemantic(excl);
    return jaccardSimilarity(titleTokens, exclTokens) >= 0.35 || excl.toLowerCase().includes(title.toLowerCase());
  });
}

export function normalizeProjectDeliveryOutput(
  raw: RawProjectDeliveryOutput,
  input: GenerateProjectDeliveryRequest,
): NormalizedProjectDelivery {
  const warnings: string[] = [];
  let invalidReferencesRemoved = 0;
  let duplicatesFlagged = 0;

  const validRequirementIds = new Set(
    input.discoveryData.discoveredRequirements.map((req) => req.id),
  );
  const auditByReq = new Map(
    input.verificationReport.requirementAudits.map((a) => [a.requirementId, a]),
  );
  const refinedByReq = new Map(
    input.refinementReport.refinedRequirements.map((r) => [r.originalRequirementId, r]),
  );
  const priorityByReq = new Map<string, RequirementPriority>(
    input.prioritisationReport.assessments.map((a) => [a.requirementId, a.priority]),
  );
  const evidenceStatusByReq = new Map<string, EvidenceVerificationStatus>(
    input.verificationReport.requirementAudits.map((a) => [
      a.requirementId,
      a.verificationStatus,
    ]),
  );

  const validCriterionIds = new Set<string>();
  const criterionById = new Map<string, { reqId: string; status: 'established' | 'proposed' }>();
  for (const ref of input.refinementReport.refinedRequirements) {
    for (const ac of ref.proposedAcceptanceCriteria) {
      validCriterionIds.add(ac.id);
      criterionById.set(ac.id, { reqId: ref.originalRequirementId, status: ac.status });
    }
  }

  const validIssueIds = new Set<string>([
    ...input.verificationReport.issues.map((i) => i.issueId),
    ...(input.discoveryData.missingInformation ?? []).map((m) => m.id),
    ...(input.discoveryData.ambiguities ?? []).map((a) => a.id),
    ...(input.discoveryData.contradictions ?? []).map((c) => c.id),
  ]);

  const explicitExclusionTexts = input.projectBrief.scope.outOfScope.map((e) => e.text);

  // 1) Normalize Deliverables with stable DEL-### IDs
  const tempKeyToDelId = new Map<string, string>();
  raw.deliverables.forEach((del, idx) => {
    const delId = `DEL-${String(idx + 1).padStart(3, '0')}`;
    tempKeyToDelId.set(del.tempKey.trim(), delId);
    tempKeyToDelId.set(del.title.trim().toLowerCase(), delId);
  });

  const deliverables: ProjectDeliverable[] = raw.deliverables.map((del, idx) => {
    const deliverableId = `DEL-${String(idx + 1).padStart(3, '0')}`;
    const reqCheck = sanitizeIds(del.relatedRequirementIds, validRequirementIds);
    const acCheck = sanitizeIds(del.relatedAcceptanceCriteriaIds, validCriterionIds);
    invalidReferencesRemoved += reqCheck.removed + acCheck.removed;

    // Resolve parent reference safely (prevent self-parenting)
    let parentDeliverableId: string | null = null;
    if (del.parentTempKey) {
      const candidate = tempKeyToDelId.get(del.parentTempKey.trim());
      if (candidate && candidate !== deliverableId) {
        parentDeliverableId = candidate;
      } else {
        invalidReferencesRemoved += 1;
      }
    }

    const hasVerifiedConfirmedReq = reqCheck.validIds.some((reqId) => {
      const audit = auditByReq.get(reqId);
      return (
        audit?.finalClassification === 'confirmed' && audit.verificationStatus === 'VERIFIED'
      );
    });
    const allReqsMissingOrUnverified =
      reqCheck.validIds.length > 0 &&
      reqCheck.validIds.every((reqId) => {
        const audit = auditByReq.get(reqId);
        return (
          audit?.finalClassification === 'missing' ||
          audit?.verificationStatus === 'UNVERIFIED' ||
          audit?.verificationStatus === 'INVALID'
        );
      });

    // Enforce classification integrity rules deterministically
    let classification: DeliverableClassification = del.classification;
    if (classification === 'out_of_scope') {
      if (!matchesExplicitExclusion(del.title, explicitExclusionTexts)) {
        classification = 'unresolved';
        warnings.push(
          `${deliverableId} ("${del.title}") could not be verified as explicitly excluded and was reclassified to "unresolved".`,
        );
      }
    } else if (classification === 'established' && !hasVerifiedConfirmedReq) {
      classification = allReqsMissingOrUnverified ? 'unresolved' : 'proposed';
      warnings.push(
        `${deliverableId} ("${del.title}") had no verified confirmed requirement and was downgraded from "established" to "${classification}".`,
      );
    }

    const evidenceIds = Array.from(
      new Set(reqCheck.validIds.flatMap((id) => auditByReq.get(id)?.evidenceIds ?? [])),
    );

    const completionConditions: DeliverableCompletionCondition[] = del.completionConditions.map(
      (cond, cIdx) => {
        const status =
          cond.status === 'established' && hasVerifiedConfirmedReq ? 'established' : 'proposed';
        return {
          id: `${deliverableId}-CC-${String(cIdx + 1).padStart(2, '0')}`,
          statement: cond.statement.trim(),
          status,
          requiresClientApproval: status === 'proposed',
        };
      },
    );

    return {
      deliverableId,
      parentDeliverableId,
      title: del.title.trim(),
      description: del.description.trim(),
      category: del.category.trim(),
      classification,
      relatedRequirementIds: reqCheck.validIds,
      relatedAcceptanceCriteriaIds: acCheck.validIds,
      evidenceIds,
      priority: pickHighestPriority(reqCheck.validIds, priorityByReq),
      deliveryStatus: 'not_started',
      evidenceStatus: pickWorstEvidenceStatus(reqCheck.validIds, evidenceStatusByReq),
      approvalStatus: classification === 'out_of_scope' ? 'out_of_scope' : 'pending_review',
      dependencies: [],
      dependencyOrigin: [],
      assumptions: del.assumptions,
      exclusions: del.exclusions,
      completionConditions,
      clientApprovalRequired: classification !== 'established',
      rationale: del.rationale.trim(),
    };
  });

  // Derive deliverable dependencies strictly from Phase 7 dependencyGraph.edges (preserving origin)
  const delIdsByReq = new Map<string, string[]>();
  for (const del of deliverables) {
    for (const reqId of del.relatedRequirementIds) {
      const list = delIdsByReq.get(reqId) ?? [];
      list.push(del.deliverableId);
      delIdsByReq.set(reqId, list);
    }
  }

  for (const edge of input.prioritisationReport.dependencyGraph.edges) {
    if (edge.relationshipType !== 'depends_on' && edge.relationshipType !== 'requires') {
      continue;
    }
    const sourceDels = delIdsByReq.get(edge.sourceId) ?? [];
    const targetDels = delIdsByReq.get(edge.targetId) ?? [];
    for (const srcDelId of sourceDels) {
      const srcDel = deliverables.find((d) => d.deliverableId === srcDelId);
      if (!srcDel) continue;
      for (const tgtDelId of targetDels) {
        if (tgtDelId === srcDelId) continue;
        if (!srcDel.dependencies.includes(tgtDelId)) {
          srcDel.dependencies.push(tgtDelId);
          srcDel.dependencyOrigin.push({
            targetDeliverableId: tgtDelId,
            origin: edge.origin,
          });
        }
      }
    }
  }

  // Deterministic duplicate deliverable detection
  const duplicateDeliverables: DuplicateDeliverableCandidate[] = [];
  for (let i = 0; i < deliverables.length; i += 1) {
    const a = deliverables[i]!;
    const tokensA = tokenizeSemantic(a.title);
    for (let j = i + 1; j < deliverables.length; j += 1) {
      const b = deliverables[j]!;
      const tokensB = tokenizeSemantic(b.title);
      const sim = jaccardSimilarity(tokensA, tokensB);
      if (sim >= 0.75) {
        duplicatesFlagged += 1;
        duplicateDeliverables.push({
          id: `DUP-DEL-${String(duplicateDeliverables.length + 1).padStart(3, '0')}`,
          deliverableIdA: a.deliverableId,
          deliverableIdB: b.deliverableId,
          explanation: `"${a.title}" and "${b.title}" share high title overlap (${Math.round(sim * 100)}%). Review whether to keep separate or consolidate.`,
          suggestedAction: 'manual_review',
        });
      }
    }
  }

  // 2) Normalize Client Clarification Questions with stable Q-### IDs
  const blockedReqIdsFromGraph = new Set(
    input.prioritisationReport.blockedRequirements.map((b) => b.requirementId),
  );

  const questions: ClientClarificationQuestion[] = raw.questions.map((q, idx) => {
    const questionId = `Q-${String(idx + 1).padStart(3, '0')}`;
    const reqCheck = sanitizeIds(q.relatedRequirementIds, validRequirementIds);
    const issueCheck = sanitizeIds(q.originatingIssueIds, validIssueIds);
    invalidReferencesRemoved += reqCheck.removed + issueCheck.removed;

    const delIdSet = new Set<string>();
    for (const key of q.relatedDeliverableTempKeys) {
      const resolved = tempKeyToDelId.get(key.trim());
      if (resolved) {
        delIdSet.add(resolved);
      } else {
        invalidReferencesRemoved += 1;
      }
    }
    // Also connect via shared requirements
    for (const reqId of reqCheck.validIds) {
      for (const delId of delIdsByReq.get(reqId) ?? []) {
        delIdSet.add(delId);
      }
    }

    const blockedRequirementIds = reqCheck.validIds.filter((reqId) => {
      const prio = priorityByReq.get(reqId);
      return (
        blockedReqIdsFromGraph.has(reqId) ||
        prio === 'critical' ||
        (prio === 'high' && q.priority === 'critical')
      );
    });

    return {
      questionId,
      questionTitle: q.questionTitle.trim(),
      questionText: q.questionText.trim(),
      category: q.category.trim(),
      relatedRequirementIds: reqCheck.validIds,
      relatedDeliverableIds: Array.from(delIdSet),
      originatingIssueIds: issueCheck.validIds,
      priority: q.priority,
      urgency: q.urgency,
      blocksImplementation: blockedRequirementIds.length > 0 || q.priority === 'critical',
      blockedRequirementIds,
      impactIfUnanswered: q.impactIfUnanswered.trim(),
      suggestedAnswerOptions: q.suggestedAnswerOptions,
      rationale: q.rationale.trim(),
      // Never invent deadlines or client answers!
      recommendedDecisionDeadline: null,
      responseStatus: 'unanswered',
      clientAnswer: null,
      answerDate: null,
      supportingNotes: null,
      approvalStatus: 'pending_review',
    };
  });

  // Deterministic semantic duplicate question detection (never auto-deletes)
  const duplicateQuestions: DuplicateQuestionCandidate[] = [];
  for (let i = 0; i < questions.length; i += 1) {
    const a = questions[i]!;
    const tokensA = tokenizeSemantic(`${a.questionTitle} ${a.questionText}`);
    for (let j = i + 1; j < questions.length; j += 1) {
      const b = questions[j]!;
      const tokensB = tokenizeSemantic(`${b.questionTitle} ${b.questionText}`);
      const sim = jaccardSimilarity(tokensA, tokensB);
      if (sim >= 0.5) {
        duplicatesFlagged += 1;
        duplicateQuestions.push({
          id: `DUP-Q-${String(duplicateQuestions.length + 1).padStart(3, '0')}`,
          questionIdA: a.questionId,
          questionIdB: b.questionId,
          similarityScore: Number(sim.toFixed(2)),
          explanation: `${a.questionId} and ${b.questionId} may ask about the same decision (${Math.round(sim * 100)}% concept overlap). Consider consolidating during review.`,
          suggestedAction: 'consolidate',
        });
      }
    }
  }

  // 3) Normalize 3-level Definition of Done with stable DOD-### IDs
  const definitionOfDone: DefinitionOfDoneEntry[] = raw.definitionOfDone.map((item, idx) => {
    const dodItemId = `DOD-${String(idx + 1).padStart(3, '0')}`;
    const reqCheck = sanitizeIds(item.relatedRequirementIds, validRequirementIds);
    const acCheck = sanitizeIds(item.relatedAcceptanceCriteriaIds, validCriterionIds);
    invalidReferencesRemoved += reqCheck.removed + acCheck.removed;

    const delIdSet = new Set<string>();
    for (const key of item.relatedDeliverableTempKeys) {
      const resolved = tempKeyToDelId.get(key.trim());
      if (resolved) {
        delIdSet.add(resolved);
      } else {
        invalidReferencesRemoved += 1;
      }
    }

    const prerequisiteRequirementIds = Array.from(
      new Set(
        input.prioritisationReport.dependencyGraph.edges
          .filter(
            (e) =>
              (e.relationshipType === 'depends_on' || e.relationshipType === 'requires') &&
              reqCheck.validIds.includes(e.sourceId),
          )
          .map((e) => e.targetId),
      ),
    );
    const prerequisiteDeliverableIds = Array.from(
      new Set(
        Array.from(delIdSet).flatMap(
          (delId) => deliverables.find((d) => d.deliverableId === delId)?.dependencies ?? [],
        ),
      ),
    );

    return {
      dodItemId,
      title: item.title.trim(),
      description: item.description.trim(),
      level: item.level,
      relatedRequirementIds: reqCheck.validIds,
      relatedDeliverableIds: Array.from(delIdSet),
      relatedAcceptanceCriteriaIds: acCheck.validIds,
      prerequisiteRequirementIds,
      prerequisiteDeliverableIds,
      category: item.category.trim(),
      verificationMethod: item.verificationMethod,
      evidenceRequired: item.evidenceRequired.trim(),
      priority: item.priority,
      // Never auto-complete DoD items!
      status: 'not_started',
      approvalStatus: 'pending_review',
      requiresClientApproval:
        item.requiresClientApproval ||
        item.level === 'project' ||
        item.verificationMethod === 'Client Acceptance',
      rationale: item.rationale.trim(),
    };
  });

  // 4) Build bidirectional Traceability Matrix
  const traceability: DeliveryTraceabilityRow[] = input.discoveryData.discoveredRequirements.map(
    (req) => {
      const refined = refinedByReq.get(req.id);
      const audit = auditByReq.get(req.id);
      return {
        requirementId: req.id,
        requirementTitle: refined?.refinedTitle ?? req.title,
        priority: priorityByReq.get(req.id) ?? 'medium',
        evidenceIds: audit?.evidenceIds ?? [],
        acceptanceCriteriaIds: (refined?.proposedAcceptanceCriteria ?? []).map((ac) => ac.id),
        deliverableIds: deliverables
          .filter((d) => d.relatedRequirementIds.includes(req.id))
          .map((d) => d.deliverableId),
        questionIds: questions
          .filter((q) => q.relatedRequirementIds.includes(req.id))
          .map((q) => q.questionId),
        dodItemIds: definitionOfDone
          .filter((item) => item.relatedRequirementIds.includes(req.id))
          .map((item) => item.dodItemId),
      };
    },
  );

  if (invalidReferencesRemoved > 0) {
    warnings.push(
      `Removed ${invalidReferencesRemoved} unverified or fabricated reference(s) while normalizing Phase 9 outputs.`,
    );
  }
  if (duplicatesFlagged > 0) {
    warnings.push(
      `Flagged ${duplicatesFlagged} potential duplicate deliverable/question pair(s) for manual review (none auto-deleted).`,
    );
  }

  // Compute all 7 upstream fingerprints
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
  const briefFingerprint = computeSourceFingerprint(JSON.stringify(input.projectBrief));

  return {
    deliveryId: `DLV-${sourceFingerprint.slice(0, 8).toUpperCase()}`,
    sourceFingerprint,
    contextFingerprint,
    discoveryFingerprint,
    verificationFingerprint,
    refinementFingerprint,
    prioritisationFingerprint,
    briefFingerprint,
    deliverables,
    duplicateDeliverables,
    questions,
    duplicateQuestions,
    definitionOfDone,
    traceability,
    summary: {
      totalDeliverables: deliverables.length,
      establishedDeliverables: deliverables.filter((d) => d.classification === 'established')
        .length,
      proposedDeliverables: deliverables.filter((d) => d.classification === 'proposed').length,
      unresolvedDeliverables: deliverables.filter((d) => d.classification === 'unresolved')
        .length,
      outOfScopeDeliverables: deliverables.filter((d) => d.classification === 'out_of_scope')
        .length,
      totalQuestions: questions.length,
      criticalQuestions: questions.filter((q) => q.priority === 'critical').length,
      highQuestions: questions.filter((q) => q.priority === 'high').length,
      blockingQuestions: questions.filter((q) => q.blocksImplementation).length,
      duplicateQuestionPairs: duplicateQuestions.length,
      totalDoDItems: definitionOfDone.length,
      requirementLevelDoD: definitionOfDone.filter((d) => d.level === 'requirement').length,
      deliverableLevelDoD: definitionOfDone.filter((d) => d.level === 'deliverable').length,
      projectLevelDoD: definitionOfDone.filter((d) => d.level === 'project').length,
    },
    warnings,
    invalidReferencesRemoved,
    duplicatesFlagged,
  };
}
