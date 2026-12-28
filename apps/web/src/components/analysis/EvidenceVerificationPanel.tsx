import type {
  EvidenceRecord,
  EvidenceRelationship,
  EvidenceVerificationStatus,
  RequirementAuditRecord,
  UserReviewDecision,
  VerificationAuditReport,
} from '@briefready/shared-types';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  Loader2,
  Quote,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface EvidenceVerificationPanelProps {
  originalRequest: string;
  report: VerificationAuditReport | null;
  isVerifying: boolean;
  verificationError: string | null;
  reviewDecisions: Record<string, UserReviewDecision>;
  onRunVerification: () => void;
  onSetReviewDecision: (issueId: string, decision: UserReviewDecision) => void;
}

const STATUS_BADGE: Record<EvidenceVerificationStatus, { label: string; className: string }> = {
  VERIFIED: {
    label: 'Verified',
    className: 'border-confirmed-border bg-confirmed-bg text-confirmed',
  },
  PARTIALLY_VERIFIED: {
    label: 'Partially Verified',
    className: 'border-border bg-surface-subtle text-primary',
  },
  UNVERIFIED: {
    label: 'Unverified',
    className: 'border-border bg-surface-subtle text-muted-foreground',
  },
  NEEDS_REVIEW: {
    label: 'Needs Review',
    className: 'border-unclear-border bg-unclear-bg text-unclear',
  },
  INVALID: {
    label: 'Invalid',
    className: 'border-missing-border bg-missing-bg text-missing',
  },
};

const RELATIONSHIP_LABELS: Record<EvidenceRelationship, string> = {
  directly_supports: 'Directly supports',
  partially_supports: 'Partially supports',
  contextually_supports: 'Contextually supports',
  does_not_support: 'Does not support',
  no_evidence_available: 'No evidence available',
};

const REVIEW_LABELS: Record<UserReviewDecision, string> = {
  reviewed: 'Reviewed',
  accepted_as_inference: 'Accepted as inference',
  requires_clarification: 'Requires client clarification',
};

interface HighlightSegment {
  text: string;
  record: EvidenceRecord | null;
}

function buildHighlightSegments(
  originalRequest: string,
  evidenceRecords: EvidenceRecord[],
): HighlightSegment[] {
  // Highlight strictly explicit/unclear verified client quotes — NEVER inferred-only text.
  const eligible = evidenceRecords
    .filter(
      (rec) =>
        (rec.evidenceType === 'explicit_quote' || rec.evidenceType === 'unclear_quote') &&
        rec.startOffset >= 0 &&
        rec.endOffset > rec.startOffset &&
        rec.endOffset <= originalRequest.length,
    )
    .sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);

  const segments: HighlightSegment[] = [];
  let cursor = 0;

  for (const record of eligible) {
    if (record.startOffset < cursor) continue; // skip overlapping span deterministically
    if (record.startOffset > cursor) {
      segments.push({ text: originalRequest.slice(cursor, record.startOffset), record: null });
    }
    segments.push({
      text: originalRequest.slice(record.startOffset, record.endOffset),
      record,
    });
    cursor = record.endOffset;
  }

  if (cursor < originalRequest.length) {
    segments.push({ text: originalRequest.slice(cursor), record: null });
  }

  return segments;
}

function RequirementAuditCard({
  audit,
  evidenceMap,
  expanded,
  highlighted,
  onToggle,
  onJumpToEvidence,
}: {
  audit: RequirementAuditRecord;
  evidenceMap: Map<string, EvidenceRecord>;
  expanded: boolean;
  highlighted: boolean;
  onToggle: () => void;
  onJumpToEvidence: (evidenceId: string) => void;
}) {
  const badge = STATUS_BADGE[audit.verificationStatus];
  const linkedEvidence = audit.evidenceIds
    .map((id) => evidenceMap.get(id))
    .filter((rec): rec is EvidenceRecord => Boolean(rec));

  return (
    <article
      className={cn(
        'rounded-md border bg-card text-xs transition-colors',
        highlighted ? 'border-primary ring-1 ring-primary' : 'border-border',
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full flex-wrap items-center gap-2 p-3.5 text-left hover:bg-surface-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span className="font-mono text-[11px] text-muted-foreground">{audit.requirementId}</span>
        <span className="font-semibold text-foreground">{audit.requirementTitle}</span>
        <span
          className={cn(
            'inline-flex items-center rounded-sm border px-2 py-0.5 text-[10px] font-medium',
            badge.className,
          )}
        >
          {badge.label}
        </span>
        <span className="ml-auto text-[11px] capitalize text-muted-foreground">
          {audit.originalClassification !== audit.finalClassification
            ? `${audit.originalClassification} → ${audit.finalClassification}`
            : audit.finalClassification}
        </span>
      </button>

      {expanded ? (
        <div className="space-y-2.5 border-t border-border px-4 pb-3.5 pt-3 pl-9">
          <p className="text-muted-foreground">{audit.explanation}</p>
          <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            <span>
              <strong className="text-foreground">Relationship:</strong>{' '}
              {RELATIONSHIP_LABELS[audit.evidenceRelationship]}
            </span>
            <span>
              <strong className="text-foreground">Sources:</strong>{' '}
              {audit.sourceIds.length > 0 ? audit.sourceIds.join(', ') : 'None'}
            </span>
          </div>

          {linkedEvidence.length > 0 ? (
            <div className="space-y-1.5">
              {linkedEvidence.map((rec) => (
                <div
                  key={rec.evidenceId}
                  className="flex flex-wrap items-start justify-between gap-2 rounded-sm border border-border bg-background px-2.5 py-2"
                >
                  <div className="space-y-0.5">
                    <p className="flex items-start gap-1.5 text-foreground">
                      <Quote className="mt-0.5 h-3 w-3 shrink-0 text-confirmed" aria-hidden="true" />
                      <span>“{rec.exactQuote}”</span>
                    </p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {rec.evidenceId} · {rec.sourceId} · offsets [{rec.startOffset}, {rec.endOffset})
                      {rec.occurrenceCount > 1 ? ` · ${rec.occurrenceCount} occurrences` : ''}
                      {rec.requirementIds.length > 1
                        ? ` · shared with ${rec.requirementIds.join(', ')}`
                        : ''}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onJumpToEvidence(rec.evidenceId)}
                  >
                    Highlight in request
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function EvidenceVerificationPanel({
  originalRequest,
  report,
  isVerifying,
  verificationError,
  reviewDecisions,
  onRunVerification,
  onSetReviewDecision,
}: EvidenceVerificationPanelProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [activeEvidenceId, setActiveEvidenceId] = useState<string | null>(null);
  const [activeReqId, setActiveReqId] = useState<string | null>(null);

  const evidenceMap = useMemo(() => {
    const map = new Map<string, EvidenceRecord>();
    for (const rec of report?.evidenceRecords ?? []) {
      map.set(rec.evidenceId, rec);
    }
    return map;
  }, [report?.evidenceRecords]);

  const segments = useMemo(
    () => buildHighlightSegments(originalRequest, report?.evidenceRecords ?? []),
    [originalRequest, report?.evidenceRecords],
  );

  function toggleExpanded(reqId: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(reqId)) next.delete(reqId);
      else next.add(reqId);
      return next;
    });
  }

  function handleSelectHighlight(record: EvidenceRecord) {
    setActiveEvidenceId(record.evidenceId);
    const firstReq = record.requirementIds[0] ?? null;
    setActiveReqId(firstReq);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      for (const reqId of record.requirementIds) {
        next.add(reqId);
      }
      return next;
    });
  }

  return (
    <section
      className="space-y-4 border-t border-border pt-6"
      aria-label="Evidence Verification & Traceability"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            <span>Evidence Verification &amp; Traceability</span>
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Deterministically checks every discovered requirement against the immutable original
            client request (no extra AI calls).
          </p>
        </div>

        <Button type="button" onClick={onRunVerification} disabled={isVerifying}>
          {isVerifying ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Verifying Evidence…</span>
            </>
          ) : (
            <span>{report ? 'Re-verify Evidence' : 'Verify Evidence'}</span>
          )}
        </Button>
      </div>

      {verificationError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-missing-border bg-missing-bg px-3.5 py-2.5 text-xs text-missing"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{verificationError}</span>
        </div>
      ) : null}

      {!report ? (
        <Card>
          <CardContent className="p-5 text-xs text-muted-foreground">
            Click <strong className="text-foreground">Verify Evidence</strong> to run deterministic
            quotation, offset, source-reference, and classification audits against your Phase 4
            requirements.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {report.isStale ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-unclear-border bg-unclear-bg px-3.5 py-2.5 text-xs text-unclear"
            >
              <span className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                This verification report is stale because the source request changed. Re-verify to
                update offsets and audit status.
              </span>
              <Button type="button" variant="outline" size="sm" onClick={onRunVerification}>
                Re-verify Now
              </Button>
            </div>
          ) : null}

          {/* A. Verification Overview */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              {
                label: 'Checked',
                count: report.summary.totalRequirementsChecked,
                className: 'text-foreground',
              },
              { label: 'Verified', count: report.summary.verified, className: 'text-confirmed' },
              {
                label: 'Partially Verified',
                count: report.summary.partiallyVerified,
                className: 'text-primary',
              },
              {
                label: 'Unverified',
                count: report.summary.unverified,
                className: 'text-muted-foreground',
              },
              {
                label: 'Needs Review',
                count: report.summary.needsReview,
                className: 'text-unclear',
              },
              { label: 'Invalid', count: report.summary.invalid, className: 'text-missing' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-md border border-border bg-card p-3">
                <p className="text-[11px] font-medium text-muted-foreground">{stat.label}</p>
                <p className={cn('mt-1 text-xl font-semibold tabular-nums', stat.className)}>
                  {stat.count}
                </p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
            {/* B. Original Request Highlighting */}
            <Card className="lg:col-span-5">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">
                  Original Client Request (SRC-001)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p className="leading-relaxed text-foreground">
                  {segments.map((seg, idx) =>
                    seg.record ? (
                      <mark
                        key={`${seg.record.evidenceId}-${idx}`}
                        onClick={() => handleSelectHighlight(seg.record!)}
                        className={cn(
                          'cursor-pointer rounded-sm px-0.5 transition-colors',
                          seg.record.evidenceType === 'explicit_quote'
                            ? 'bg-confirmed-bg text-confirmed'
                            : 'bg-unclear-bg text-unclear',
                          activeEvidenceId === seg.record.evidenceId && 'ring-1 ring-primary',
                        )}
                        title={`${seg.record.evidenceId}: ${seg.record.requirementIds.join(', ')}`}
                      >
                        {seg.text}
                      </mark>
                    ) : (
                      <span key={`plain-${idx}`}>{seg.text}</span>
                    ),
                  )}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">
                  Fingerprint: {report.sourceFingerprint} · Inferred items are never highlighted as
                  explicit quotes.
                </p>
              </CardContent>
            </Card>

            {/* C. Evidence Explorer */}
            <div className="space-y-2 lg:col-span-7">
              <h3 className="text-sm font-semibold text-foreground">
                Requirement-to-Evidence Traceability
              </h3>
              {report.requirementAudits.length === 0 ? (
                <p className="rounded-md border border-dashed border-border bg-card px-4 py-6 text-center text-xs text-muted-foreground">
                  No discovered requirements to audit.
                </p>
              ) : (
                report.requirementAudits.map((audit) => (
                  <RequirementAuditCard
                    key={audit.requirementId}
                    audit={audit}
                    evidenceMap={evidenceMap}
                    expanded={expandedIds.has(audit.requirementId)}
                    highlighted={activeReqId === audit.requirementId}
                    onToggle={() => toggleExpanded(audit.requirementId)}
                    onJumpToEvidence={(evdId) => setActiveEvidenceId(evdId)}
                  />
                ))
              )}
            </div>
          </div>

          {/* D. Verification Issues + Separate User Review Decisions */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                {report.issues.length === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-confirmed" aria-hidden="true" />
                ) : (
                  <HelpCircle className="h-4 w-4 text-unclear" aria-hidden="true" />
                )}
                <span>Verification Issues ({report.issues.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {report.issues.length === 0 ? (
                <p className="text-muted-foreground">
                  No quotation, offset, source-reference, or classification issues detected.
                </p>
              ) : (
                report.issues.map((issue) => {
                  const currentReview = reviewDecisions[issue.issueId];
                  return (
                    <div
                      key={issue.issueId}
                      className="space-y-2 rounded-sm border border-border bg-background px-3 py-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {issue.issueId}
                        </span>
                        <span className="rounded-sm border border-unclear-border bg-unclear-bg px-1.5 py-0.5 text-[10px] font-medium text-unclear">
                          {issue.issueType}
                        </span>
                        <span className="rounded-sm border border-border bg-card px-1.5 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
                          {issue.severity}
                        </span>
                        {currentReview ? (
                          <span className="ml-auto rounded-sm border border-primary/30 bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-primary">
                            User note: {REVIEW_LABELS[currentReview]}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-foreground">{issue.message}</p>
                      <p className="text-muted-foreground">
                        <strong className="text-foreground">Action:</strong>{' '}
                        {issue.recommendedAction}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] text-muted-foreground">Mark review:</span>
                        {(
                          [
                            'reviewed',
                            'accepted_as_inference',
                            'requires_clarification',
                          ] as const
                        ).map((decision) => (
                          <Button
                            key={decision}
                            type="button"
                            variant={currentReview === decision ? 'default' : 'outline'}
                            size="sm"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => onSetReviewDecision(issue.issueId, decision)}
                          >
                            {REVIEW_LABELS[decision]}
                          </Button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  );
}
