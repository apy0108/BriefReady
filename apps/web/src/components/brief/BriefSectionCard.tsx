import { Check, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { CopyButton } from '@/components/common/CopyButton';
import { ArtifactLabelBadge } from '@/components/common/StatusBadges';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import type { BriefSection } from '@/types/domain';

export interface BriefSectionCardProps {
  section: BriefSection;
  copied: boolean;
  onCopy: () => void;
  onSave: (content: string) => void;
}

export function BriefSectionCard({ section, copied, onCopy, onSave }: BriefSectionCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(section.content);

  function handleStartEdit() {
    setDraft(section.content);
    setIsEditing(true);
  }

  function handleSave() {
    onSave(draft);
    setIsEditing(false);
  }

  function handleCancel() {
    setDraft(section.content);
    setIsEditing(false);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground">{section.heading}</h2>
          <ArtifactLabelBadge label={section.epistemicLabel} />
          {section.isEdited ? (
            <span className="rounded-sm border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-primary">
              Edited
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {!isEditing ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleStartEdit}
              aria-label={`Edit ${section.heading}`}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </Button>
          ) : null}
          <CopyButton
            label="Copy"
            copied={copied}
            onCopy={onCopy}
            aria-label={`Copy ${section.heading}`}
          />
        </div>
      </CardHeader>

      <CardContent className="pt-0">
        {isEditing ? (
          <div className="space-y-2.5">
            <Textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={5}
              aria-label={`${section.heading} content`}
              className="min-h-[120px] text-sm leading-relaxed"
            />
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleCancel}>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cancel</span>
              </Button>
              <Button type="button" size="sm" onClick={handleSave}>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save locally</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {section.content.trim() || (
              <span className="italic text-muted-foreground">To be confirmed</span>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
