import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface HowItWorksDialogProps {
  open: boolean;
  onClose: () => void;
}

export function HowItWorksDialog({ open, onClose }: HowItWorksDialogProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-it-works-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-md border border-border bg-card p-6 text-foreground shadow-sm"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="how-it-works-title" className="text-lg font-semibold">
              How BriefReady Works
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Structured scoping that separates facts from assumptions before development begins.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Close How It Works dialog"
            className="h-8 w-8 p-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <ol className="mt-5 space-y-3 text-sm">
          <li className="rounded-md border border-border bg-background p-3">
            <p className="font-medium">1. Paste a raw client request</p>
            <p className="mt-0.5 text-muted-foreground">
              Enter an email, chat message, or discovery note and choose Essential or Deep Analysis.
            </p>
          </li>
          <li className="rounded-md border border-border bg-background p-3">
            <p className="font-medium">2. Review evidence-backed classifications</p>
            <p className="mt-0.5 text-muted-foreground">
              Every requirement is classified as{' '}
              <strong className="text-confirmed">Confirmed</strong> (explicit quote),{' '}
              <strong className="text-unclear">Unclear</strong> (vague quote), or{' '}
              <strong className="text-missing">Missing</strong> (clarification opportunity with no
              fabricated quote).
            </p>
          </li>
          <li className="rounded-md border border-border bg-background p-3">
            <p className="font-medium">3. Edit and copy client-ready outputs</p>
            <p className="mt-0.5 text-muted-foreground">
              Refine the Project Brief, Deliverables Checklist, Client Questions, and Definition of
              Done directly in your session, then copy what you need.
            </p>
          </li>
        </ol>

        <div className="mt-5 flex justify-end">
          <Button type="button" onClick={onClose}>
            Got it
          </Button>
        </div>
      </div>
    </div>
  );
}
