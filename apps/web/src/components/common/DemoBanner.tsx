import { Info } from 'lucide-react';

export function DemoBanner() {
  return (
    <div
      role="note"
      className="flex items-start gap-2 rounded-md border border-border bg-surface-subtle px-3 py-2 text-xs text-muted-foreground"
    >
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
      <span>
        <strong className="font-medium text-foreground">Demo / Mock Analysis Mode:</strong> Phase 2
        uses curated mock fixtures to demonstrate the workspace and evidence highlighting. Live
        Gemini API intelligence will be connected in Phases 3–10.
      </span>
    </div>
  );
}
