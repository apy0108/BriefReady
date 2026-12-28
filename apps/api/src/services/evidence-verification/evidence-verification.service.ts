import type {
  DiscoveredRequirement,
  DiscoveryStatus,
  EvidenceRecord,
  EvidenceRelationship,
  EvidenceSource,
  EvidenceVerificationStatus,
  IssueSeverity,
  RequirementAuditRecord,
  VerificationAuditReport,
  VerificationIssue,
  VerificationIssueType,
  VerifyEvidenceRequest,
} from '@briefready/shared-types';
import { computeSourceFingerprint, findAllQuotesInText } from '@briefready/shared-utils';

export const ORIGINAL_SOURCE_ID = 'SRC-001';
export const PHASE3_SOURCE_ID = 'SRC-002';
export const PHASE4_SOURCE_ID = 'SRC-003';
export const USER_NOTES_SOURCE_ID = 'SRC-004';

function buildSources(input: VerifyEvidenceRequest, verifiedAt: string): EvidenceSource[] {
  const sources: EvidenceSource[] = [
    {
      sourceId: ORIGINAL_SOURCE_ID,
      sourceType: 'original_client_request',
      label: 'Original Client Request',
      content: input.originalRequest,
      fingerprint: computeSourceFingerprint(input.originalRequest),
      createdAt: verifiedAt,
      provenance: 'client_original',
      immutable: true,
    },
    {
      sourceId: PHASE3_SOURCE_ID,
      sourceType: 'phase3_project_context',
      label: 'Phase 3 Project Context (AI interpretation)',
      fingerprint: computeSourceFingerprint(JSON.stringify(input.projectContext)),
      createdAt: verifiedAt,
      provenance: 'ai_interpretation',
      immutable: true,
    },
    {
      sourceId: PHASE4_SOURCE_ID,
      sourceType: 'phase4_requirement_discovery',
      label: 'Phase 4 Discovered Requirements (AI output)',
      fingerprint: computeSourceFingerprint(JSON.stringify(input.discoveryData.discoveredRequirements)),
      createdAt: verifiedAt,
      provenance: 'ai_interpretation',
      immutable: true,
    },
  ];

  if (input.userNotes && input.userNotes.trim().length > 0) {
    sources.push({
      sourceId: USER_NOTES_SOURCE_ID,
      sourceType: 'user_clarification_note',
      label: 'User Working Notes',
      content: input.userNotes,
      fingerprint: computeSourceFingerprint(input.userNotes),
      createdAt: verifiedAt,
      provenance: 'user_note',
      immutable: false,
    });
  }

  return sources;
}

function classifyEvidenceType(status: DiscoveryStatus): EvidenceRecord['evidenceType'] {
  if (status === 'confirmed') return 'explicit_quote';
  if (status === 'unclear') return 'unclear_quote';
  return 'trigger_quote';
}

function hasVerifiedSlice(sourceText: string, start: number, end: number, exactQuote: string): boolean {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) {
    return false;
  }
  if (end > sourceText.length) {
    return false;
  }
  return sourceText.slice(start, end) === exactQuote;
}

const STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'has',
  'in',
  'into',
  'is',
  'it',
  'my',
  'of',
  'on',
  'or',
  'our',
  'that',
  'the',
  'this',
  'to',
  'using',
  'with',
  'your',
]);

const GENERIC_SCOPE_WORDS = new Set([
  'area',
  'capability',
  'component',
  'display',
  'feature',
  'functionality',
  'implementation',
  'interface',
  'item',
  'list',
  'listing',
  'module',
  'page',
  'requirement',
  'screen',
  'section',
  'support',
  'system',
  'view',
]);

function stemToken(raw: string): string {
  let token = raw.toLowerCase();
  if (token.length > 4 && token.endsWith('ies')) {
    token = `${token.slice(0, -3)}y`;
  } else if (token.length > 4 && token.endsWith('es') && !token.endsWith('ses')) {
    token = token.slice(0, -2);
  } else if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) {
    token = token.slice(0, -1);
  }
  return token;
}

function tokenizeContent(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok))
    .map(stemToken);
}

function tokenMatchesQuote(titleToken: string, quoteTokens: string[]): boolean {
  return quoteTokens.some((qTok) => {
    if (qTok === titleToken) return true;
    const minLen = Math.min(qTok.length, titleToken.length);
    return minLen >= 4 && (qTok.startsWith(titleToken) || titleToken.startsWith(qTok));
  });
}

interface QuoteCoverageResult {
  matched: string[];
  unmatched: string[];
  ratio: number;
  isPartial: boolean;
}

/**
 * Evaluates deterministically whether a verbatim quote covers the core terms of a
 * requirement title. Never guesses semantics; simply flags specific title terms
 * that extend beyond the cited client phrasing (e.g. "case study detail" vs.
 * "showcase my projects").
 */
function evaluateQuoteCoverage(title: string, exactQuote: string): QuoteCoverageResult {
  const quoteTokens = tokenizeContent(exactQuote);
  const coreTitleTokens = Array.from(
    new Set(tokenizeContent(title).filter((tok) => !GENERIC_SCOPE_WORDS.has(tok))),
  );

  if (coreTitleTokens.length === 0) {
    return { matched: [], unmatched: [], ratio: 1, isPartial: false };
  }

  const matched: string[] = [];
  const unmatched: string[] = [];
  for (const tok of coreTitleTokens) {
    if (tokenMatchesQuote(tok, quoteTokens)) {
      matched.push(tok);
    } else {
      unmatched.push(tok);
    }
  }

  const ratio = matched.length / coreTitleTokens.length;
  const isPartial = unmatched.length >= 2 && ratio < 0.5;
  return { matched, unmatched, ratio, isPartial };
}

/**
 * Checks whether a contradiction quote overlaps any verified quote attached to a requirement.
 */
function buildContradictoryQuoteSet(input: VerifyEvidenceRequest): Set<string> {
  const set = new Set<string>();
  for (const contradiction of input.discoveryData.contradictions ?? []) {
    for (const q of contradiction.evidenceQuotes) {
      const normalized = q.trim().toLowerCase();
      if (normalized.length > 0) {
        set.add(normalized);
      }
    }
  }
  return set;
}

export class EvidenceVerificationService {
  /**
   * Pure deterministic evidence verification & traceability audit (zero LLM calls).
   * Verifies exact quotations, UTF-16 character offsets against the immutable original request,
   * source references, classification consistency, duplicates, and contradictions.
   */
  verify(input: VerifyEvidenceRequest, options?: { verifiedAt?: string }): VerificationAuditReport {
    const verifiedAt = options?.verifiedAt ?? new Date().toISOString();
    const originalText = input.originalRequest;
    const sourceFingerprint = computeSourceFingerprint(originalText);
    const sources = buildSources(input, verifiedAt);
    const validSourceIds = new Set(sources.map((s) => s.sourceId));
    const requirements: DiscoveredRequirement[] = input.discoveryData.discoveredRequirements;
    const validRequirementIds = new Set(requirements.map((r) => r.id));

    const issues: VerificationIssue[] = [];
    const issueCounter = { value: 0 };
    const addIssue = (params: {
      issueType: VerificationIssueType;
      severity: IssueSeverity;
      requirementId: string | null;
      evidenceId: string | null;
      sourceId: string | null;
      message: string;
      recommendedAction: string;
    }): string => {
      issueCounter.value += 1;
      const issueId = `ISS-${String(issueCounter.value).padStart(3, '0')}`;
      issues.push({ issueId, ...params });
      return issueId;
    };

    // Map unique spans (sourceId:startOffset:endOffset) -> EvidenceRecord
    const evidenceBySpanKey = new Map<string, EvidenceRecord>();
    const evidenceCounter = { value: 0 };
    let duplicateEvidenceCount = 0;

    const registerEvidence = (params: {
      sourceId: string;
      exactQuote: string;
      startOffset: number;
      endOffset: number;
      allMatches: Array<{ startOffset: number; endOffset: number }>;
      evidenceType: EvidenceRecord['evidenceType'];
      requirementId: string;
      status: EvidenceVerificationStatus;
    }): { record: EvidenceRecord; isDuplicate: boolean } => {
      const spanKey = `${params.sourceId}:${params.startOffset}:${params.endOffset}`;
      const existing = evidenceBySpanKey.get(spanKey);
      if (existing) {
        if (!existing.requirementIds.includes(params.requirementId)) {
          existing.requirementIds.push(params.requirementId);
        }
        return { record: existing, isDuplicate: true };
      }

      evidenceCounter.value += 1;
      const evidenceId = `EVD-${String(evidenceCounter.value).padStart(3, '0')}`;
      const record: EvidenceRecord = {
        evidenceId,
        sourceId: params.sourceId,
        exactQuote: params.exactQuote,
        startOffset: params.startOffset,
        endOffset: params.endOffset,
        occurrenceCount: params.allMatches.length,
        otherOccurrences: params.allMatches.slice(1),
        evidenceType: params.evidenceType,
        requirementIds: [params.requirementId],
        verificationStatus: params.status,
      };
      evidenceBySpanKey.set(spanKey, record);
      return { record, isDuplicate: false };
    };

    const contradictoryQuotes = buildContradictoryQuoteSet(input);
    const requirementAudits: RequirementAuditRecord[] = [];
    const requirementIssuesMap = new Map<string, string[]>();
    const recordReqIssue = (reqId: string, issueId: string) => {
      const list = requirementIssuesMap.get(reqId) ?? [];
      list.push(issueId);
      requirementIssuesMap.set(reqId, list);
    };

    let classificationInconsistencies = 0;
    let unsupportedQuotations = 0;
    let missingEvidenceReferences = 0;
    let invalidSourcePositions = 0;
    let contradictoryEvidenceCount = 0;

    // 1. Audit every discovered requirement deterministically.
    for (const req of requirements) {
      const originalClassification: DiscoveryStatus = req.status;
      let finalClassification: DiscoveryStatus = req.status;
      const evidenceIds: string[] = [];
      const sourceIds: string[] = [];
      const reqIssueIds: string[] = [];
      let evidenceRelationship: EvidenceRelationship;
      let verificationStatus: EvidenceVerificationStatus;
      const explanations: string[] = [];

      const claimedQuote = req.evidence?.quote ?? null;
      const claimedSource = req.evidence?.source ?? null;

      // Reject non-client source claims if any ever appear outside 'original_request'.
      if (req.evidence !== null && claimedSource !== 'original_request') {
        invalidSourcePositions += 1;
        const issueId = addIssue({
          issueType: 'INVALID_SOURCE_REFERENCE',
          severity: 'high',
          requirementId: req.id,
          evidenceId: null,
          sourceId: String(claimedSource),
          message: `Requirement "${req.title}" references unsupported source "${String(claimedSource)}".`,
          recommendedAction: 'Link evidence exclusively to the immutable original client request.',
        });
        reqIssueIds.push(issueId);
      }

      const matches = claimedQuote ? findAllQuotesInText(originalText, claimedQuote) : [];
      const primaryMatch = matches[0] ?? null;

      // Verify exact slice invariant: originalText.slice(start, end) === exactQuote
      const offsetValid =
        primaryMatch !== null &&
        hasVerifiedSlice(
          originalText,
          primaryMatch.startIndex,
          primaryMatch.endIndex,
          primaryMatch.exactQuote,
        );

      if (primaryMatch !== null && !offsetValid) {
        invalidSourcePositions += 1;
        const issueId = addIssue({
          issueType: 'INVALID_SOURCE_POSITION',
          severity: 'critical',
          requirementId: req.id,
          evidenceId: null,
          sourceId: ORIGINAL_SOURCE_ID,
          message: `Calculated offsets for requirement "${req.title}" failed exact slice verification.`,
          recommendedAction: 'Re-run verification against the unmodified client request.',
        });
        reqIssueIds.push(issueId);
      }

      if (req.status === 'confirmed') {
        if (!claimedQuote) {
          missingEvidenceReferences += 1;
          classificationInconsistencies += 1;
          finalClassification = 'missing';
          evidenceRelationship = 'no_evidence_available';
          verificationStatus = 'INVALID';
          explanations.push(
            'Confirmed claim has no supporting source quotation; downgraded to missing in audit.',
          );
          const issueId = addIssue({
            issueType: 'UNSUPPORTED_CONFIRMED_CLAIM',
            severity: 'critical',
            requirementId: req.id,
            evidenceId: null,
            sourceId: ORIGINAL_SOURCE_ID,
            message: `Requirement "${req.title}" is classified as confirmed without supporting evidence.`,
            recommendedAction: 'Attach a verified verbatim quote or reclassify as inferred/missing.',
          });
          reqIssueIds.push(issueId);
        } else if (!primaryMatch || !offsetValid) {
          unsupportedQuotations += 1;
          classificationInconsistencies += 1;
          finalClassification = 'missing';
          evidenceRelationship = 'does_not_support';
          verificationStatus = 'INVALID';
          explanations.push(
            'Claimed quotation could not be verified verbatim in the original client request.',
          );
          const issueId = addIssue({
            issueType: 'INVALID_QUOTATION',
            severity: 'critical',
            requirementId: req.id,
            evidenceId: null,
            sourceId: ORIGINAL_SOURCE_ID,
            message: `Requirement "${req.title}" cites a quotation that does not appear verbatim in the original request.`,
            recommendedAction: 'Replace with an exact quote from the client request or downgrade.',
          });
          reqIssueIds.push(issueId);
        } else {
          const reg = registerEvidence({
            sourceId: ORIGINAL_SOURCE_ID,
            exactQuote: primaryMatch.exactQuote,
            startOffset: primaryMatch.startIndex,
            endOffset: primaryMatch.endIndex,
            allMatches: matches.map((m) => ({
              startOffset: m.startIndex,
              endOffset: m.endIndex,
            })),
            evidenceType: classifyEvidenceType('confirmed'),
            requirementId: req.id,
            status: 'VERIFIED',
          });
          evidenceIds.push(reg.record.evidenceId);
          sourceIds.push(ORIGINAL_SOURCE_ID);

          // Evaluate evidence relevance independently per requirement:
          // a shared quote may directly support one requirement while only partially
          // supporting a more specific/derived requirement introducing unsupported details.
          const coverage = evaluateQuoteCoverage(req.title, primaryMatch.exactQuote);
          const isDecomposedReuse = Boolean(req.parentRequirementId) && reg.isDuplicate;

          if (coverage.isPartial || isDecomposedReuse) {
            evidenceRelationship = 'partially_supports';
            verificationStatus = 'PARTIALLY_VERIFIED';
            classificationInconsistencies += 1;
            const detailNote =
              coverage.unmatched.length > 0
                ? ` Unsupported detail terms not present in quote: ${coverage.unmatched.join(', ')}.`
                : '';
            explanations.push(
              `Quote "${primaryMatch.exactQuote}" at [${primaryMatch.startIndex}, ${primaryMatch.endIndex}) in ${ORIGINAL_SOURCE_ID} only partially supports "${req.title}".${detailNote}`,
            );
            const issueId = addIssue({
              issueType: 'CLASSIFICATION_MISMATCH',
              severity: 'medium',
              requirementId: req.id,
              evidenceId: reg.record.evidenceId,
              sourceId: ORIGINAL_SOURCE_ID,
              message: `Requirement "${req.title}" includes details beyond quote "${primaryMatch.exactQuote}".${detailNote}`,
              recommendedAction:
                'Confirm the additional details with the client or classify derived details as inferred.',
            });
            reqIssueIds.push(issueId);
          } else {
            evidenceRelationship = 'directly_supports';
            verificationStatus = 'VERIFIED';
            explanations.push(
              `Verified exact quote "${primaryMatch.exactQuote}" at [${primaryMatch.startIndex}, ${primaryMatch.endIndex}) in ${ORIGINAL_SOURCE_ID}.`,
            );
          }

          if (contradictoryQuotes.has(primaryMatch.exactQuote.trim().toLowerCase())) {
            contradictoryEvidenceCount += 1;
            verificationStatus = 'NEEDS_REVIEW';
            const issueId = addIssue({
              issueType: 'CONTRADICTORY_EVIDENCE',
              severity: 'high',
              requirementId: req.id,
              evidenceId: reg.record.evidenceId,
              sourceId: ORIGINAL_SOURCE_ID,
              message: `Evidence for "${req.title}" is also referenced inside a detected contradiction.`,
              recommendedAction: 'Resolve the conflict with the client before finalizing scope.',
            });
            reqIssueIds.push(issueId);
            explanations.push('Flagged because this quote participates in a detected contradiction.');
          }
        }
      } else if (req.status === 'unclear') {
        if (!claimedQuote) {
          missingEvidenceReferences += 1;
          classificationInconsistencies += 1;
          finalClassification = 'missing';
          evidenceRelationship = 'no_evidence_available';
          verificationStatus = 'INVALID';
          explanations.push('Unclear claim has no supporting quotation from the client request.');
          const issueId = addIssue({
            issueType: 'UNSUPPORTED_UNCLEAR_CLAIM',
            severity: 'high',
            requirementId: req.id,
            evidenceId: null,
            sourceId: ORIGINAL_SOURCE_ID,
            message: `Requirement "${req.title}" is classified as unclear without citing the vague phrase.`,
            recommendedAction: 'Cite the exact vague phrase or reclassify as missing.',
          });
          reqIssueIds.push(issueId);
        } else if (!primaryMatch || !offsetValid) {
          unsupportedQuotations += 1;
          classificationInconsistencies += 1;
          finalClassification = 'missing';
          evidenceRelationship = 'does_not_support';
          verificationStatus = 'INVALID';
          explanations.push('Claimed unclear quotation is not verbatim in the original request.');
          const issueId = addIssue({
            issueType: 'INVALID_QUOTATION',
            severity: 'high',
            requirementId: req.id,
            evidenceId: null,
            sourceId: ORIGINAL_SOURCE_ID,
            message: `Unclear requirement "${req.title}" cites a non-verbatim quotation.`,
            recommendedAction: 'Verify the exact client phrasing or reclassify as missing.',
          });
          reqIssueIds.push(issueId);
        } else {
          const reg = registerEvidence({
            sourceId: ORIGINAL_SOURCE_ID,
            exactQuote: primaryMatch.exactQuote,
            startOffset: primaryMatch.startIndex,
            endOffset: primaryMatch.endIndex,
            allMatches: matches.map((m) => ({
              startOffset: m.startIndex,
              endOffset: m.endIndex,
            })),
            evidenceType: classifyEvidenceType('unclear'),
            requirementId: req.id,
            status: 'NEEDS_REVIEW',
          });
          evidenceIds.push(reg.record.evidenceId);
          sourceIds.push(ORIGINAL_SOURCE_ID);
          evidenceRelationship = 'partially_supports';
          verificationStatus = 'NEEDS_REVIEW';
          explanations.push(
            `Verified quote "${primaryMatch.exactQuote}" at [${primaryMatch.startIndex}, ${primaryMatch.endIndex}); wording requires client clarification.`,
          );

          if (contradictoryQuotes.has(primaryMatch.exactQuote.trim().toLowerCase())) {
            contradictoryEvidenceCount += 1;
            const issueId = addIssue({
              issueType: 'CONTRADICTORY_EVIDENCE',
              severity: 'high',
              requirementId: req.id,
              evidenceId: reg.record.evidenceId,
              sourceId: ORIGINAL_SOURCE_ID,
              message: `Evidence for unclear requirement "${req.title}" participates in a detected contradiction.`,
              recommendedAction: 'Clarify the conflicting statements with the client.',
            });
            reqIssueIds.push(issueId);
          }
        }
      } else if (req.status === 'inferred') {
        if (req.basis === 'explicit') {
          classificationInconsistencies += 1;
          const issueId = addIssue({
            issueType: 'CLASSIFICATION_MISMATCH',
            severity: 'high',
            requirementId: req.id,
            evidenceId: null,
            sourceId: PHASE4_SOURCE_ID,
            message: `Inferred requirement "${req.title}" was marked with explicit basis; inferred items cannot be promoted to confirmed.`,
            recommendedAction: 'Keep classification as inferred and confirm with the client.',
          });
          reqIssueIds.push(issueId);
        }

        if (!claimedQuote) {
          sourceIds.push(PHASE3_SOURCE_ID);
          evidenceRelationship = 'no_evidence_available';
          verificationStatus = req.basis === 'explicit' ? 'NEEDS_REVIEW' : 'UNVERIFIED';
          explanations.push(
            'Derived from contextual analysis with no direct client quotation (structurally valid inferred requirement).',
          );
        } else if (!primaryMatch || !offsetValid) {
          unsupportedQuotations += 1;
          sourceIds.push(PHASE3_SOURCE_ID);
          evidenceRelationship = 'does_not_support';
          verificationStatus = 'NEEDS_REVIEW';
          explanations.push(
            'Trigger quotation attached to inferred requirement could not be verified verbatim.',
          );
          const issueId = addIssue({
            issueType: 'INVALID_QUOTATION',
            severity: 'medium',
            requirementId: req.id,
            evidenceId: null,
            sourceId: ORIGINAL_SOURCE_ID,
            message: `Inferred requirement "${req.title}" has an unverified trigger quotation.`,
            recommendedAction: 'Remove the unverified quote and retain only contextual reasoning.',
          });
          reqIssueIds.push(issueId);
        } else {
          const reg = registerEvidence({
            sourceId: ORIGINAL_SOURCE_ID,
            exactQuote: primaryMatch.exactQuote,
            startOffset: primaryMatch.startIndex,
            endOffset: primaryMatch.endIndex,
            allMatches: matches.map((m) => ({
              startOffset: m.startIndex,
              endOffset: m.endIndex,
            })),
            evidenceType: 'trigger_quote',
            requirementId: req.id,
            status: 'PARTIALLY_VERIFIED',
          });
          evidenceIds.push(reg.record.evidenceId);
          sourceIds.push(ORIGINAL_SOURCE_ID, PHASE3_SOURCE_ID);
          evidenceRelationship = 'contextually_supports';
          verificationStatus = 'PARTIALLY_VERIFIED';
          const inferredCoverage = evaluateQuoteCoverage(req.title, primaryMatch.exactQuote);
          const inferredDetailNote =
            inferredCoverage.unmatched.length > 0
              ? ` Unsupported details not explicitly stated in trigger quote: ${inferredCoverage.unmatched.join(', ')}.`
              : '';
          explanations.push(
            `Contextually inferred from verified trigger phrase "${primaryMatch.exactQuote}" at [${primaryMatch.startIndex}, ${primaryMatch.endIndex}); not explicitly confirmed as a requirement.${inferredDetailNote}`,
          );
        }
      } else {
        // missing
        if (claimedQuote) {
          classificationInconsistencies += 1;
          evidenceRelationship = 'does_not_support';
          verificationStatus = 'INVALID';
          explanations.push(
            'Requirement is classified as missing yet carries a quotation claim.',
          );
          const issueId = addIssue({
            issueType: 'CLASSIFICATION_MISMATCH',
            severity: 'medium',
            requirementId: req.id,
            evidenceId: null,
            sourceId: ORIGINAL_SOURCE_ID,
            message: `Missing requirement "${req.title}" unexpectedly includes a quotation.`,
            recommendedAction: 'Remove the quotation or reclassify as unclear/confirmed if verified.',
          });
          reqIssueIds.push(issueId);
        } else {
          evidenceRelationship = 'no_evidence_available';
          verificationStatus = 'UNVERIFIED';
          explanations.push(
            'Not stated in the original client request; treat as a clarification opportunity.',
          );
        }
      }

      for (const issueId of reqIssueIds) {
        recordReqIssue(req.id, issueId);
      }

      requirementAudits.push({
        requirementId: req.id,
        requirementTitle: req.title,
        originalClassification,
        finalClassification,
        evidenceIds: Array.from(new Set(evidenceIds)),
        sourceIds: Array.from(new Set(sourceIds)),
        evidenceRelationship,
        verificationStatus,
        issueIds: Array.from(new Set(reqIssueIds)),
        explanation: explanations.join(' '),
        verifiedAt,
      });
    }

    // 2. Validate optional explicit external evidence claims (source ID, offsets, req ID).
    const seenExternalClaims = new Set<string>();
    for (const claim of input.evidenceClaims ?? []) {
      const claimKey = `${claim.requirementId}:${claim.sourceId}:${claim.quote.trim().toLowerCase()}:${claim.startOffset ?? 'auto'}:${claim.endOffset ?? 'auto'}`;
      if (seenExternalClaims.has(claimKey)) {
        duplicateEvidenceCount += 1;
        addIssue({
          issueType: 'DUPLICATE_EVIDENCE',
          severity: 'low',
          requirementId: validRequirementIds.has(claim.requirementId) ? claim.requirementId : null,
          evidenceId: null,
          sourceId: validSourceIds.has(claim.sourceId) ? claim.sourceId : null,
          message: `Duplicate evidence claim detected for requirement "${claim.requirementId}".`,
          recommendedAction: 'Deduplicate identical evidence records referencing the same span.',
        });
        continue;
      }
      seenExternalClaims.add(claimKey);

      if (!validRequirementIds.has(claim.requirementId)) {
        addIssue({
          issueType: 'INVALID_REQUIREMENT_REFERENCE',
          severity: 'high',
          requirementId: null,
          evidenceId: null,
          sourceId: claim.sourceId,
          message: `Evidence claim references unknown requirement ID "${claim.requirementId}".`,
          recommendedAction: 'Remove orphaned evidence references or remap to a valid requirement.',
        });
        continue;
      }

      if (!validSourceIds.has(claim.sourceId)) {
        invalidSourcePositions += 1;
        addIssue({
          issueType: 'INVALID_SOURCE_REFERENCE',
          severity: 'high',
          requirementId: claim.requirementId,
          evidenceId: null,
          sourceId: claim.sourceId,
          message: `Evidence claim references nonexistent source ID "${claim.sourceId}".`,
          recommendedAction: `Use a valid source ID (${Array.from(validSourceIds).join(', ')}).`,
        });
        continue;
      }

      if (claim.sourceId !== ORIGINAL_SOURCE_ID) {
        classificationInconsistencies += 1;
        addIssue({
          issueType: 'INVALID_SOURCE_REFERENCE',
          severity: 'medium',
          requirementId: claim.requirementId,
          evidenceId: null,
          sourceId: claim.sourceId,
          message: `Source "${claim.sourceId}" is not the original client request and cannot serve as direct client evidence.`,
          recommendedAction: 'Cite SRC-001 for explicit client statements.',
        });
        continue;
      }

      if (claim.startOffset !== undefined || claim.endOffset !== undefined) {
        if (
          claim.startOffset === undefined ||
          claim.endOffset === undefined ||
          !hasVerifiedSlice(originalText, claim.startOffset, claim.endOffset, claim.quote)
        ) {
          invalidSourcePositions += 1;
          addIssue({
            issueType: 'INVALID_SOURCE_POSITION',
            severity: 'high',
            requirementId: claim.requirementId,
            evidenceId: null,
            sourceId: claim.sourceId,
            message: `Supplied offsets [${claim.startOffset ?? '?'}, ${claim.endOffset ?? '?'}) do not match the claimed quotation.`,
            recommendedAction: 'Recalculate offsets against the unmodified original client request.',
          });
        }
      } else if (findAllQuotesInText(originalText, claim.quote).length === 0) {
        unsupportedQuotations += 1;
        addIssue({
          issueType: 'INVALID_QUOTATION',
          severity: 'high',
          requirementId: claim.requirementId,
          evidenceId: null,
          sourceId: claim.sourceId,
          message: `Claimed quotation for "${claim.requirementId}" was not found in the original request.`,
          recommendedAction: 'Remove or correct the quotation before relying on this evidence.',
        });
      }
    }

    // 3. Collect deduplicated evidence records.
    // Legitimately sharing one verified evidence span across multiple requirements
    // does NOT emit a noisy DUPLICATE_EVIDENCE warning — each requirement's support
    // strength is evaluated independently above.
    const evidenceRecords = Array.from(evidenceBySpanKey.values());

    // 4. Calculate summary statistics deterministically from final audit arrays.
    let verified = 0;
    let partiallyVerified = 0;
    let unverified = 0;
    let needsReview = 0;
    let invalid = 0;

    for (const audit of requirementAudits) {
      if (audit.verificationStatus === 'VERIFIED') verified += 1;
      else if (audit.verificationStatus === 'PARTIALLY_VERIFIED') partiallyVerified += 1;
      else if (audit.verificationStatus === 'UNVERIFIED') unverified += 1;
      else if (audit.verificationStatus === 'NEEDS_REVIEW') needsReview += 1;
      else invalid += 1;
    }

    const overallStatus: EvidenceVerificationStatus =
      invalid > 0 || invalidSourcePositions > 0
        ? 'INVALID'
        : needsReview > 0 || contradictoryEvidenceCount > 0
          ? 'NEEDS_REVIEW'
          : partiallyVerified > 0
            ? 'PARTIALLY_VERIFIED'
            : verified > 0 && unverified === 0
              ? 'VERIFIED'
              : 'UNVERIFIED';

    return {
      runId: input.runId ?? null,
      sourceFingerprint,
      verifiedAt,
      sources,
      evidenceRecords,
      requirementAudits,
      issues,
      summary: {
        totalRequirementsChecked: requirementAudits.length,
        verified,
        partiallyVerified,
        unverified,
        needsReview,
        invalid,
        classificationInconsistencies,
        unsupportedQuotations,
        missingEvidenceReferences,
        invalidSourcePositions,
        duplicateEvidenceCount,
        contradictoryEvidenceCount,
        overallStatus,
      },
      isStale: false,
    };
  }
}
