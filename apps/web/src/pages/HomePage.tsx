import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import type { HealthCheckResult } from '@/types/api';

export interface HomePageProps {
  health: HealthCheckResult;
}

export function HomePage({ health }: HomePageProps) {
  const [requestText, setRequestText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(
      'Requirement analysis is not enabled yet. Phase 1 verifies project setup and API connectivity only.',
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          BriefReady
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Transform unstructured client project requests into structured, evidence-backed, and
          editable project briefs.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Client Project Request</CardTitle>
          <CardDescription>
            Placeholder input for Phase 1 infrastructure verification. AI analysis and evidence
            verification will be integrated in later phases.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="project-request"
                className="block text-sm font-medium text-foreground"
              >
                Project request
              </label>
              <Textarea
                id="project-request"
                name="projectRequest"
                value={requestText}
                onChange={(event) => {
                  setRequestText(event.target.value);
                  if (notice) {
                    setNotice(null);
                  }
                }}
                placeholder="Paste a client email or project message here..."
                rows={6}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Backend connectivity:{' '}
                <span className="font-medium text-foreground capitalize">{health.status}</span>
                {health.status !== 'checking' ? ` — ${health.message}` : ''}
              </p>

              <Button type="submit" disabled={requestText.trim().length === 0}>
                Analyse Request
              </Button>
            </div>

            {notice ? (
              <div
                role="status"
                className="rounded-md border border-border bg-secondary px-3 py-2 text-xs text-secondary-foreground"
              >
                {notice}
              </div>
            ) : null}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
