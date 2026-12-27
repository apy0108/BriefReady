import type {
  ProjectContext,
  ProjectContextItem,
  ProjectUnderstandingMeta,
} from '@briefready/shared-types';
import { findQuoteInText } from '@briefready/shared-utils';
import { Quote, Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { ContextBasisBadge } from '@/components/analysis/ContextBasisBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export interface ProjectContextPanelProps {
  originalRequest: string;
  projectContext: ProjectContext;
  meta: ProjectUnderstandingMeta;
}

function EvidenceQuote({ quote }: { quote: string | null }) {
  if (!quote) return null;
  return (
    <p className="mt-1 inline-flex items-start gap-1 rounded-sm border border-confirmed-border bg-confirmed-bg px-2 py-0.5 text-[11px] text-foreground">
      <Quote className="mt-0.5 h-3 w-3 shrink-0 text-confirmed" aria-hidden="true" />
      <span>“{quote}”</span>
    </p>
  );
}

function ContextItemList({ title, items }: { title: string; items: ProjectContextItem[] }) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="mt-1 text-xs italic text-muted-foreground">None identified in request.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((item, idx) => (
            <li
              key={`${item.name}-${idx}`}
              className="rounded-md border border-border bg-background px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">{item.name}</span>
                <ContextBasisBadge basis={item.basis} />
              </div>
              {item.description ? (
                <p className="mt-1 leading-relaxed text-muted-foreground">{item.description}</p>
              ) : null}
              <EvidenceQuote quote={item.evidence} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ProjectContextPanel({
  originalRequest,
  projectContext,
  meta,
}: ProjectContextPanelProps) {
  const highlightedRequest = useMemo(() => {
    const quotes: Array<{ start: number; end: number }> = [];
    const addQuote = (basis: string, evidence: string | null) => {
      if (basis !== 'explicit' || !evidence) return;
      const match = findQuoteInText(originalRequest, evidence);
      if (match) {
        quotes.push({ start: match.startIndex, end: match.endIndex });
      }
    };

    addQuote(projectContext.primaryObjective.basis, projectContext.primaryObjective.evidence);
    for (const item of projectContext.targetUsers) addQuote(item.basis, item.evidence);
    for (const item of projectContext.secondaryUsers) addQuote(item.basis, item.evidence);
    for (const item of projectContext.stakeholders) addQuote(item.basis, item.evidence);
    for (const wf of projectContext.primaryWorkflows) addQuote(wf.basis, wf.evidence);
    for (const item of projectContext.coreConcepts) addQuote(item.basis, item.evidence);
    for (const item of projectContext.projectCharacteristics) addQuote(item.basis, item.evidence);
    for (const c of projectContext.contextualConsiderations) addQuote(c.basis, c.evidence);

    quotes.sort((a, b) => a.start - b.start || a.end - b.end);
    const merged: Array<{ start: number; end: number }> = [];
    for (const span of quotes) {
      const prev = merged.at(-1);
      if (!prev || span.start > prev.end) {
        merged.push({ ...span });
      } else if (span.end > prev.end) {
        prev.end = span.end;
      }
    }

    if (merged.length === 0) return [originalRequest];

    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    for (const span of merged) {
      if (span.start > cursor) {
        nodes.push(<span key={`t-${cursor}`}>{originalRequest.slice(cursor, span.start)}</span>);
      }
      nodes.push(
        <mark
          key={`m-${span.start}`}
          className="rounded-sm border border-confirmed-border bg-confirmed-bg px-0.5 text-foreground"
        >
          {originalRequest.slice(span.start, span.end)}
        </mark>,
      );
      cursor = span.end;
    }
    if (cursor < originalRequest.length) {
      nodes.push(<span key={`t-${cursor}`}>{originalRequest.slice(cursor)}</span>);
    }
    return nodes;
  }, [originalRequest, projectContext]);

  return (
    <div className="space-y-6">
      {/* Live AI indicator & Phase 3 honest scope banner */}
      <div
        role="status"
        className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-confirmed-border bg-confirmed-bg px-4 py-3 text-xs text-foreground"
      >
        <div className="flex items-start gap-2">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-confirmed" aria-hidden="true" />
          <div>
            <p className="font-semibold">Live AI Project Context Analysis</p>
            <p className="mt-0.5 text-muted-foreground">
              Generated dynamically via Google Gemini API ({meta.model}, prompt v
              {meta.promptVersion}
              ). Use <strong className="text-foreground">Requirement Discovery</strong> below for
              Phase 4 dynamic scoping. Brief, deliverables, client questions, and Definition of Done
              generation arrive in later phases.
            </p>
            {meta.unverifiedEvidenceDowngrades > 0 ? (
              <p className="mt-1 font-medium text-unclear">
                Grounding guard: {meta.unverifiedEvidenceDowngrades} unverified explicit claim(s)
                were downgraded to Inferred with quotes stripped.
              </p>
            ) : null}
          </div>
        </div>
        <span className="rounded-sm border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-primary">
          {meta.analysisMode === 'deep' ? 'Deep Context Mode' : 'Essential Context Mode'}
        </span>
      </div>

      {/* Project Identity */}
      <Card>
        <CardContent className="p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Project Identity
          </p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {projectContext.projectTitle}
          </h1>

          <dl className="mt-4 grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Project Type</dt>
              <dd className="mt-0.5 font-medium text-foreground">{projectContext.projectType}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Domain</dt>
              <dd className="mt-0.5 font-medium text-foreground">{projectContext.domain}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground">Subdomain</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {projectContext.subdomain ?? 'Not specified'}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Verbatim Original Request */}
        <section className="lg:col-span-5" aria-label="Original client request">
          <Card className="lg:sticky lg:top-28">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Original Client Request</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div
                data-testid="live-original-request-text"
                className="whitespace-pre-wrap rounded-md border border-border bg-background p-4 text-sm leading-relaxed text-foreground"
              >
                {highlightedRequest}
              </div>
              <p className="text-xs text-muted-foreground">
                Highlighted phrases represent verified explicit provenance quotes supporting the
                extracted context. Inferred and unknown items are never highlighted.
              </p>
            </CardContent>
          </Card>
        </section>

        {/* Extracted Dynamic Context */}
        <section className="space-y-5 lg:col-span-7" aria-label="Extracted project context">
          {/* Primary Objective */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">Project Objective</CardTitle>
                <ContextBasisBadge basis={projectContext.primaryObjective.basis} />
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-foreground">{projectContext.primaryObjective.description}</p>
              <EvidenceQuote quote={projectContext.primaryObjective.evidence} />
              <div className="grid gap-3 border-t border-border pt-3 text-xs sm:grid-cols-2">
                <div>
                  <p className="font-medium text-muted-foreground">Problem Addressed</p>
                  <p className="mt-0.5 text-foreground">
                    {projectContext.primaryObjective.problemAddressed ?? 'Not specified'}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-muted-foreground">Intended Outcome</p>
                  <p className="mt-0.5 text-foreground">
                    {projectContext.primaryObjective.intendedOutcome ?? 'Not specified'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Users & Stakeholders */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Users &amp; Stakeholders</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ContextItemList title="Primary Target Users" items={projectContext.targetUsers} />
              <ContextItemList title="Secondary Users" items={projectContext.secondaryUsers} />
              <ContextItemList title="Other Stakeholders" items={projectContext.stakeholders} />
            </CardContent>
          </Card>

          {/* Primary Workflows */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Primary Workflows</CardTitle>
            </CardHeader>
            <CardContent>
              {projectContext.primaryWorkflows.length === 0 ? (
                <p className="text-xs italic text-muted-foreground">
                  No clear workflows identified from this request.
                </p>
              ) : (
                <div className="space-y-3">
                  {projectContext.primaryWorkflows.map((wf, idx) => (
                    <div
                      key={`${wf.name}-${idx}`}
                      className="space-y-2 rounded-md border border-border bg-background p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-foreground">{wf.name}</h3>
                        <ContextBasisBadge basis={wf.basis} />
                      </div>
                      <p className="leading-relaxed text-muted-foreground">{wf.description}</p>
                      <EvidenceQuote quote={wf.evidence} />
                      <dl className="grid gap-2 border-t border-border pt-2 sm:grid-cols-3">
                        <div>
                          <dt className="font-medium text-muted-foreground">Actors</dt>
                          <dd className="mt-0.5 text-foreground">
                            {wf.actors.length > 0 ? wf.actors.join(', ') : 'Not specified'}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-medium text-muted-foreground">Input</dt>
                          <dd className="mt-0.5 text-foreground">{wf.input ?? 'Not specified'}</dd>
                        </div>
                        <div>
                          <dt className="font-medium text-muted-foreground">Output</dt>
                          <dd className="mt-0.5 text-foreground">{wf.output ?? 'Not specified'}</dd>
                        </div>
                      </dl>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Core Concepts & Characteristics */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Core Concepts &amp; Characteristics
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ContextItemList title="Core Concepts" items={projectContext.coreConcepts} />
              <ContextItemList
                title="Project Characteristics (Contextual Labels)"
                items={projectContext.projectCharacteristics}
              />
            </CardContent>
          </Card>

          {/* Contextual Considerations */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Contextual Considerations for Future Discovery
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                These are areas to investigate during Phase 4 requirement discovery — not confirmed
                client requirements.
              </p>
            </CardHeader>
            <CardContent>
              {projectContext.contextualConsiderations.length === 0 ? (
                <p className="text-xs italic text-muted-foreground">
                  No additional contextual considerations listed.
                </p>
              ) : (
                <ul className="space-y-2">
                  {projectContext.contextualConsiderations.map((item, idx) => (
                    <li
                      key={`${item.area}-${idx}`}
                      className="rounded-md border border-border bg-background px-3 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">{item.area}</span>
                        <ContextBasisBadge basis={item.basis} />
                      </div>
                      <p className="mt-1 leading-relaxed text-muted-foreground">{item.reason}</p>
                      <EvidenceQuote quote={item.evidence} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Understanding Limitations (Unknowns) */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">
                Understanding Limitations (Unknowns)
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Details that could not be established from the client request and were not invented.
              </p>
            </CardHeader>
            <CardContent>
              {projectContext.unknowns.length === 0 ? (
                <p className="text-xs italic text-muted-foreground">No unknowns recorded.</p>
              ) : (
                <ul className="space-y-2">
                  {projectContext.unknowns.map((item, idx) => (
                    <li
                      key={`${item.topic}-${idx}`}
                      className="rounded-md border border-border bg-background px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-foreground">{item.topic}</span>
                      <p className="mt-0.5 text-muted-foreground">{item.description}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
