import type {
  DuplicateCandidate,
  ProposedAcceptanceCriterion,
  QualityDashboardAverages,
  RefinedRequirement,
  RefinementConflict,
  RefinementSummary,
  RequirementDiscoveryData,
  VerificationAuditReport,
} from '@briefready/shared-types';
import type { RawRefinementOutput } from '@briefready/schemas';
import { computeSourceFingerprint } from '@briefready/shared-utils';

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function normalizeMatchKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const CRITERION_STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'can',
  'contains',
  'contain',
  'detail',
  'details',
  'display',
  'displayed',
  'displaying',
  'each',
  'every',
  'for',
  'from',
  'has',
  'have',
  'in',
  'include',
  'includes',
  'into',
  'is',
  'it',
  'must',
  'not',
  'of',
  'on',
  'or',
  'section',
  'should',
  'show',
  'shown',
  'that',
  'the',
  'this',
  'to',
  'user',
  'users',
  'view',
  'viewed',
  'visitor',
  'visitors',
  'website',
  'will',
  'with',
]);

function normalizeCriterionWord(word: string): string {
  let tok = word.toLowerCase();
  if (tok.length > 4 && tok.endsWith('ies')) tok = `${tok.slice(0, -3)}y`;
  else if (tok.length > 4 && tok.endsWith('es') && !tok.endsWith('ses')) tok = tok.slice(0, -2);
  else if (tok.length > 3 && tok.endsWith('s') && !tok.endsWith('ss')) tok = tok.slice(0, -1);
  return tok;
}

/**
 * Checks whether an acceptance criterion marked "established" introduces specific
 * terms (e.g. "GitHub", "database", "analytics", "dark mode", "payment") that are
 * completely absent from the original client request.
 */
function findUnsupportedCriterionTerms(statement: string, originalRequest: string): string[] {
  const sourceTokens = new Set(
    originalRequest
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2)
      .map(normalizeCriterionWord),
  );

  const statementWords = statement
    .replace(/[^A-Za-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !CRITERION_STOPWORDS.has(w.toLowerCase()));

  const unsupported: string[] = [];
  for (const word of statementWords) {
    const norm = normalizeCriterionWord(word);
    const inSource =
      sourceTokens.has(norm) ||
      Array.from(sourceTokens).some(
        (s) => Math.min(s.length, norm.length) >= 4 && (s.startsWith(norm) || norm.startsWith(s)),
      );
    // Flag unmentioned capitalized proper nouns (e.g. "GitHub", "Stripe") and
    // specific non-generic capability terms not present in the original request.
    if (!inSource) {
      unsupported.push(word);
    }
  }
  return Array.from(new Set(unsupported));
}

function averageAssessable(scores: number[]): number | null {
  const valid = scores.filter((s) => s >= 1 && s <= 5);
  if (valid.length === 0) return null;
  const avg = valid.reduce((sum, val) => sum + val, 0) / valid.length;
  return Math.round(avg * 10) / 10;
}

export interface NormalizeRefinementResult {
  refinedRequirements: RefinedRequirement[];
  duplicateCandidates: DuplicateCandidate[];
  conflicts: RefinementConflict[];
  summary: RefinementSummary;
  warnings: string[];
  invalidIdsRemoved: number;
  deterministicDuplicatesAdded: number;
  sourceFingerprint: string;
  verificationFingerprint: string;
}

export function normalizeRefinementOutput(
  raw: RawRefinementOutput,
  originalRequest: string,
  discoveryData: RequirementDiscoveryData,
  verificationReport: VerificationAuditReport,
): NormalizeRefinementResult {
  const warnings: string[] = [];
  let invalidIdsRemoved = 0;
  let deterministicDuplicatesAdded = 0;

  const originalById = new Map(
    discoveryData.discoveredRequirements.map((req) => [req.id, req]),
  );
  const auditById = new Map(
    verificationReport.requirementAudits.map((audit) => [audit.requirementId, audit]),
  );

  // 1. Normalize refined requirements while strictly preserving Phase 4 & 5 traceability.
  const refinedRequirements: RefinedRequirement[] = [];
  const usedRefIds = new Set<string>();

  for (const item of raw.refinedRequirements) {
    const orig = originalById.get(item.originalRequirementId);
    if (!orig) {
      invalidIdsRemoved += 1;
      warnings.push(
        `Dropped refinement referencing unknown original requirement ID "${item.originalRequirementId}".`,
      );
      continue;
    }

    const audit = auditById.get(orig.id);
    const evidenceStatus = audit?.verificationStatus ?? 'UNVERIFIED';
    const evidenceIds = audit?.evidenceIds ?? [];
    const sourceIds = audit?.sourceIds ?? [];
    const originalClassification = audit?.finalClassification ?? orig.status;

    const validParent =
      item.parentRequirementId && originalById.has(item.parentRequirementId)
        ? item.parentRequirementId !== orig.id
          ? item.parentRequirementId
          : null
        : orig.parentRequirementId ?? null;

    // Never allow unconfirmed/unverified requirements OR criteria introducing
    // unmentioned client-request specifics (e.g. "GitHub link") to be "established".
    const canHaveEstablished =
      originalClassification === 'confirmed' && evidenceStatus === 'VERIFIED';
    const criteria: ProposedAcceptanceCriterion[] = item.proposedAcceptanceCriteria.map(
      (c, idx) => {
        const unsupportedTerms =
          c.status === 'established' && canHaveEstablished
            ? findUnsupportedCriterionTerms(c.statement, originalRequest)
            : [];
        const hasProperNoun = unsupportedTerms.some((term) => /^[A-Z]/.test(term));
        const hasUnsupportedDetails = hasProperNoun || unsupportedTerms.length >= 2;
        const effectiveStatus =
          c.status === 'established' && canHaveEstablished && !hasUnsupportedDetails
            ? 'established'
            : 'proposed';
        return {
          id: `AC-${orig.id}-${idx + 1}`,
          statement: normalizeText(c.statement),
          status: effectiveStatus,
          requiresClientApproval: effectiveStatus === 'proposed',
          basisNote:
            effectiveStatus === 'proposed' && c.status === 'established'
              ? !canHaveEstablished
                ? 'Proposed – Requires Client Approval (underlying requirement is not fully confirmed/verified).'
                : `Proposed – Requires Client Approval (introduces details not stated in original request: ${unsupportedTerms.join(', ')}).`
              : normalizeText(c.basisNote),
        };
      },
    );

    // Assign deterministic refinement ID tied to originalRequirementId so user edits
    // and approval decisions survive across re-runs even if the LLM changes raw IDs.
    let refId = `REF-${orig.id}`;
    let suffix = 2;
    while (usedRefIds.has(refId)) {
      refId = `REF-${orig.id}-${suffix}`;
      suffix += 1;
    }
    usedRefIds.add(refId);

    const requiresClientApproval =
      item.clarificationNeeded ||
      item.refinementStatus !== 'unchanged' ||
      originalClassification !== 'confirmed' ||
      criteria.some((c) => c.requiresClientApproval);

    refinedRequirements.push({
      id: refId,
      originalRequirementId: orig.id,
      title: orig.title,
      refinedTitle: normalizeText(item.refinedTitle),
      originalDescription: orig.description,
      refinedDescription: normalizeText(item.refinedDescription),
      requirementCategory: normalizeText(item.requirementCategory),
      requirementType: item.requirementType,
      additionalDimensions: Array.from(
        new Set(item.additionalDimensions.filter((d) => d !== item.requirementType)),
      ),
      originalClassification,
      refinementStatus: item.refinementStatus,
      evidenceStatus,
      qualityAssessment: item.qualityAssessment,
      qualityIssues: item.qualityIssues.map((qi) => ({
        code: qi.code,
        message: normalizeText(qi.message),
      })),
      atomicityStatus: item.atomicityStatus,
      parentRequirementId: validParent,
      duplicateCandidates: [],
      dependencies: [...orig.dependencies],
      clarificationNeeded: item.clarificationNeeded,
      clarificationQuestion: item.clarificationQuestion
        ? normalizeText(item.clarificationQuestion)
        : orig.clarificationQuestion ?? null,
      clarificationWhyItMatters: item.clarificationWhyItMatters
        ? normalizeText(item.clarificationWhyItMatters)
        : null,
      implementationImpact: item.implementationImpact
        ? normalizeText(item.implementationImpact)
        : null,
      proposedAcceptanceCriteria: criteria,
      evidenceIds: [...evidenceIds],
      sourceIds: [...sourceIds],
      refinementRationale: normalizeText(item.refinementRationale),
      requiresClientApproval,
    });
  }

  // 2. Validate AI duplicate candidates & supplement with deterministic exact-text duplicate check.
  const duplicatePairMap = new Map<string, DuplicateCandidate>();
  const makePairKey = (a: string, b: string) => (a < b ? `${a}::${b}` : `${b}::${a}`);

  for (const cand of raw.duplicateCandidates) {
    if (
      cand.requirementIdA === cand.requirementIdB ||
      !originalById.has(cand.requirementIdA) ||
      !originalById.has(cand.requirementIdB)
    ) {
      invalidIdsRemoved += 1;
      continue;
    }
    const key = makePairKey(cand.requirementIdA, cand.requirementIdB);
    if (!duplicatePairMap.has(key)) {
      duplicatePairMap.set(key, {
        id: `DUP-${String(duplicatePairMap.size + 1).padStart(3, '0')}`,
        requirementIdA: cand.requirementIdA,
        requirementIdB: cand.requirementIdB,
        overlapExplanation: normalizeText(cand.overlapExplanation),
        scopeComparison: normalizeText(cand.scopeComparison),
        suggestedAction: cand.suggestedAction,
        detectionMethod: 'ai_semantic',
      });
    }
  }

  const reqsList = discoveryData.discoveredRequirements;
  for (let i = 0; i < reqsList.length; i += 1) {
    for (let j = i + 1; j < reqsList.length; j += 1) {
      const a = reqsList[i]!;
      const b = reqsList[j]!;
      const sameTitle =
        normalizeMatchKey(a.title) === normalizeMatchKey(b.title) &&
        normalizeMatchKey(a.title).length > 0;
      const sameDesc =
        normalizeMatchKey(a.description) === normalizeMatchKey(b.description) &&
        normalizeMatchKey(a.description).length >= 15;

      if (sameTitle || sameDesc) {
        const key = makePairKey(a.id, b.id);
        if (!duplicatePairMap.has(key)) {
          deterministicDuplicatesAdded += 1;
          duplicatePairMap.set(key, {
            id: `DUP-${String(duplicatePairMap.size + 1).padStart(3, '0')}`,
            requirementIdA: a.id,
            requirementIdB: b.id,
            overlapExplanation: sameTitle
              ? 'Exact normalized title match detected deterministically.'
              : 'Exact normalized description match detected deterministically.',
            scopeComparison: 'Manual review required before considering any merge.',
            suggestedAction: 'manual_review',
            detectionMethod: 'deterministic_exact',
          });
        }
      }
    }
  }

  const duplicateCandidates = Array.from(duplicatePairMap.values());

  // Attach duplicate candidate IDs back onto matching refined requirements
  for (const dup of duplicateCandidates) {
    for (const ref of refinedRequirements) {
      if (
        ref.originalRequirementId === dup.requirementIdA ||
        ref.originalRequirementId === dup.requirementIdB
      ) {
        if (!ref.duplicateCandidates.includes(dup.id)) {
          ref.duplicateCandidates.push(dup.id);
        }
      }
    }
  }

  // 3. Validate conflicts referencing real requirement IDs.
  const conflicts: RefinementConflict[] = [];
  for (const conflict of raw.conflicts) {
    const validIds = Array.from(
      new Set(conflict.relatedRequirementIds.filter((id) => originalById.has(id))),
    );
    if (validIds.length < 2) {
      invalidIdsRemoved += 1;
      continue;
    }
    conflicts.push({
      id: `CNF-${String(conflicts.length + 1).padStart(3, '0')}`,
      relatedRequirementIds: validIds,
      description: normalizeText(conflict.description),
      supportingEvidence: conflict.supportingEvidence.map(normalizeText).filter(Boolean),
      potentialInterpretations: conflict.potentialInterpretations
        .map(normalizeText)
        .filter(Boolean),
      clarificationQuestion: normalizeText(conflict.clarificationQuestion),
    });
  }

  // 4. Compute exact summary counts & quality averages (excluding 0 = not assessable).
  const qualityAverages: QualityDashboardAverages = {
    clarity: averageAssessable(refinedRequirements.map((r) => r.qualityAssessment.clarity.score)),
    completeness: averageAssessable(
      refinedRequirements.map((r) => r.qualityAssessment.completeness.score),
    ),
    consistency: averageAssessable(
      refinedRequirements.map((r) => r.qualityAssessment.consistency.score),
    ),
    testability: averageAssessable(
      refinedRequirements.map((r) => r.qualityAssessment.testability.score),
    ),
    feasibility: averageAssessable(
      refinedRequirements.map((r) => r.qualityAssessment.feasibility.score),
    ),
    traceability: averageAssessable(
      refinedRequirements.map((r) => r.qualityAssessment.traceability.score),
    ),
  };

  const summary: RefinementSummary = {
    totalAssessed: refinedRequirements.length,
    needingRefinement: refinedRequirements.filter((r) => r.refinementStatus !== 'unchanged').length,
    readyForReview: refinedRequirements.filter((r) => r.requiresClientApproval).length,
    potentialDuplicates: duplicateCandidates.length,
    compoundRequirements: refinedRequirements.filter((r) => r.atomicityStatus === 'compound')
      .length,
    requiringClarification: refinedRequirements.filter((r) => r.clarificationNeeded).length,
    withAcceptanceCriteria: refinedRequirements.filter(
      (r) => r.proposedAcceptanceCriteria.length > 0,
    ).length,
    conflictsDetected: conflicts.length,
    qualityAverages,
  };

  return {
    refinedRequirements,
    duplicateCandidates,
    conflicts,
    summary,
    warnings,
    invalidIdsRemoved,
    deterministicDuplicatesAdded,
    sourceFingerprint: computeSourceFingerprint(originalRequest),
    verificationFingerprint: computeSourceFingerprint(
      `${verificationReport.sourceFingerprint}:${verificationReport.summary.totalRequirementsChecked}:${verificationReport.summary.verified}:${verificationReport.summary.invalid}`,
    ),
  };
}
