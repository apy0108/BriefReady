import { AlertCircle, Eraser, Loader2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { MAX_REQUEST_LENGTH, validateProjectRequest } from '@/lib/validation';
import { cn } from '@/lib/utils';
import { SAMPLE_PROJECT_PROMPTS } from '@/mocks';
import type { AnalysisMode } from '@/types/domain';

export interface AnalyzePageProps {
  rawRequest: string;
  onChangeRequest: (value: string) => void;
  analysisMode: AnalysisMode;
  onChangeMode: (mode: AnalysisMode) => void;
  isAnalyzing: boolean;
  analysisError: string | null;
  onClearError: () => void;
  onSubmit: () => void;
  recoveredJobId?: string | null;
  onClearActiveAnalysis?: () => void;
  onPreviewDemo?: () => void;
}

const MODE_OPTIONS: Array<{
  value: AnalysisMode;
  title: string;
  subtitle: string;
  description: string;
}> = [
  {
    value: 'essential',
    title: 'Essential Analysis',
    subtitle: 'Core project scoping',
    description:
      'Focus on scope, features, deliverables, deadlines, responsibilities and acceptance criteria.',
  },
  {
    value: 'deep',
    title: 'Deep Analysis',
    subtitle: 'Includes technical depth',
    description:
      'Additionally consider technical specifications, dependencies, security, performance, scalability and operational requirements.',
  },
];

export function AnalyzePage({
  rawRequest,
  onChangeRequest,
  analysisMode,
  onChangeMode,
  isAnalyzing,
  analysisError,
  onClearError,
  onSubmit,
  recoveredJobId = null,
  onClearActiveAnalysis,
}: AnalyzePageProps) {
  const [validationError, setValidationError] = useState<string | null>(null);
  const currentLength = rawRequest.length;
  const isOverLimit = currentLength > MAX_REQUEST_LENGTH;

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const check = validateProjectRequest(rawRequest);
    if (!check.valid) {
      setValidationError(check.error);
      return;
    }
    setValidationError(null);
    onClearError();
    onSubmit();
  }

  function handleClear() {
    onChangeRequest('');
    setValidationError(null);
    onClearError();
  }

  function handleLoadSample(text: string) {
    onChangeRequest(text);
    setValidationError(null);
    onClearError();
  }

  const displayedError = validationError ?? analysisError;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Turn project requests into clear, actionable briefs.
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Paste a client request, identify missing decisions and create a structured project brief
          before development begins.
        </p>
      </div>

      <div className="rounded-md border border-border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
        <strong className="font-medium text-foreground">Live AI Analysis:</strong> Submitting your
        request runs Google Gemini-powered project understanding followed by evidence-backed
        requirement discovery, verification, refinement, prioritisation, project brief generation,
        and delivery planning.
      </div>

      {recoveredJobId ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
        >
          <p>
            <strong>Recovered previous analysis</strong> (
            <code className="font-mono text-[11px]">{recoveredJobId}</code>). The input below shows
            its original request. Edit it and click <strong>Analyse Project</strong> to start a new
            analysis, or clear this session without deleting saved history.
          </p>
          {onClearActiveAnalysis ? (
            <Button type="button" variant="outline" size="sm" onClick={onClearActiveAnalysis}>
              Clear / Start New Analysis
            </Button>
          ) : null}
        </div>
      ) : null}

      <Card>
        <CardContent className="p-5 sm:p-6">
          <form onSubmit={handleFormSubmit} className="space-y-6" noValidate>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="client-project-request"
                  className="text-sm font-medium text-foreground"
                >
                  Client Project Request
                </label>
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      'text-xs tabular-nums',
                      isOverLimit ? 'font-medium text-missing' : 'text-muted-foreground',
                    )}
                    aria-live="polite"
                  >
                    {currentLength.toLocaleString()} / {MAX_REQUEST_LENGTH.toLocaleString()}{' '}
                    characters
                  </span>
                  {rawRequest.length > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleClear}
                      className="h-7 px-2 text-xs text-muted-foreground"
                    >
                      <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear input</span>
                    </Button>
                  ) : null}
                </div>
              </div>

              <Textarea
                id="client-project-request"
                name="clientProjectRequest"
                value={rawRequest}
                onChange={(event) => {
                  onChangeRequest(event.target.value);
                  if (validationError) setValidationError(null);
                  if (analysisError) onClearError();
                }}
                placeholder="Paste your client's project request here..."
                rows={8}
                aria-invalid={displayedError ? true : undefined}
                aria-describedby={displayedError ? 'request-error' : 'request-help'}
                className="min-h-[190px] resize-y text-sm leading-relaxed"
              />

              {displayedError ? (
                <p
                  id="request-error"
                  role="alert"
                  className="flex items-center gap-1.5 text-xs font-medium text-missing"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{displayedError}</span>
                </p>
              ) : (
                <p id="request-help" className="text-xs text-muted-foreground">
                  Emails, chat messages, or short project descriptions work well. Original wording
                  is preserved unchanged during analysis.
                </p>
              )}
            </div>

            {/* Loadable sample project prompts (populate editable input for live Gemini analysis) */}
            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-xs font-medium text-muted-foreground">
                Quick-fill a sample project request:
              </p>
              <div className="flex flex-wrap gap-2">
                {SAMPLE_PROJECT_PROMPTS.map((sample) => (
                  <Button
                    key={sample.id}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleLoadSample(sample.requestText)}
                    className="h-8 text-xs font-normal"
                  >
                    <span className="font-medium text-foreground">{sample.label}</span>
                    <span className="text-muted-foreground">· {sample.category}</span>
                  </Button>
                ))}
              </div>
            </div>

            {/* Analysis mode selector */}
            <fieldset className="space-y-2 border-t border-border pt-4">
              <legend className="text-sm font-medium text-foreground">Analysis Mode</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {MODE_OPTIONS.map((option) => {
                  const selected = analysisMode === option.value;
                  return (
                    <label
                      key={option.value}
                      className={cn(
                        'flex cursor-pointer flex-col rounded-md border p-3.5 transition-colors focus-within:ring-2 focus-within:ring-ring',
                        selected
                          ? 'border-primary bg-accent/60'
                          : 'border-border bg-card hover:bg-background',
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="analysisMode"
                          value={option.value}
                          checked={selected}
                          onChange={() => onChangeMode(option.value)}
                          className="mt-1 h-4 w-4 accent-primary"
                        />
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {option.title}
                            </span>
                            <span className="text-xs text-muted-foreground">{option.subtitle}</span>
                          </div>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {option.description}
                          </p>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
              <Button type="submit" size="lg" disabled={isAnalyzing}>
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Starting analysis pipeline…</span>
                  </>
                ) : (
                  <span>Analyse Project</span>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
