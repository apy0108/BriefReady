import { Check, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { ArtifactLabelBadge } from '@/components/common/StatusBadges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { ArtifactLabel, DefinitionOfDoneItem } from '@/types/domain';

export interface DodItemRowProps {
  item: DefinitionOfDoneItem;
  relatedTitle: string | null;
  onToggle: () => void;
  onUpdate: (
    patch: Pick<DefinitionOfDoneItem, 'description' | 'verificationMethod' | 'label'>,
  ) => void;
  onRemove: () => void;
}

export function DodItemRow({ item, relatedTitle, onToggle, onUpdate, onRemove }: DodItemRowProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [description, setDescription] = useState(item.description);
  const [verificationMethod, setVerificationMethod] = useState(item.verificationMethod);
  const [label, setLabel] = useState<ArtifactLabel>(item.label);

  const isComplete = item.status === 'complete';

  function handleSave() {
    if (!description.trim()) return;
    onUpdate({
      description: description.trim(),
      verificationMethod: verificationMethod.trim() || 'Manual review before sign-off',
      label,
    });
    setIsEditing(false);
  }

  function handleCancel() {
    setDescription(item.description);
    setVerificationMethod(item.verificationMethod);
    setLabel(item.label);
    setIsEditing(false);
  }

  function handleRemove() {
    if (window.confirm('Remove this Definition of Done criterion?')) {
      onRemove();
    }
  }

  return (
    <div
      className={cn(
        'rounded-md border border-border bg-card p-4',
        isComplete && 'bg-background/80',
      )}
    >
      {isEditing ? (
        <div className="space-y-3">
          <div>
            <label
              htmlFor={`dod-desc-${item.id}`}
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Acceptance Criterion
            </label>
            <Textarea
              id={`dod-desc-${item.id}`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              className="min-h-[68px]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor={`dod-verify-${item.id}`}
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Verification Method
              </label>
              <Input
                id={`dod-verify-${item.id}`}
                value={verificationMethod}
                onChange={(event) => setVerificationMethod(event.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor={`dod-label-${item.id}`}
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Status Label
              </label>
              <select
                id={`dod-label-${item.id}`}
                value={label}
                onChange={(event) => setLabel(event.target.value as ArtifactLabel)}
                className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="confirmed">Confirmed by request</option>
                <option value="suggested">Suggested criterion</option>
                <option value="to_be_confirmed">To be confirmed</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleCancel}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </Button>
            <Button type="button" size="sm" onClick={handleSave} disabled={!description.trim()}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            id={`dod-check-${item.id}`}
            checked={isComplete}
            onChange={onToggle}
            aria-label={`Mark criterion as ${isComplete ? 'pending' : 'complete'}`}
            className="mt-1 h-4 w-4 rounded-sm accent-primary"
          />

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <ArtifactLabelBadge label={item.label} />
              {relatedTitle ? (
                <span className="text-xs text-muted-foreground">
                  Related: <span className="font-medium text-foreground">{relatedTitle}</span>
                </span>
              ) : null}
            </div>

            <label
              htmlFor={`dod-check-${item.id}`}
              className={cn(
                'block cursor-pointer text-sm leading-relaxed',
                isComplete ? 'line-through text-muted-foreground' : 'font-medium text-foreground',
              )}
            >
              {item.description}
            </label>

            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Verification:</span>{' '}
              {item.verificationMethod}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsEditing(true)}
              aria-label="Edit criterion"
              className="h-8 w-8 p-0 text-muted-foreground"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            {item.isManual ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRemove}
                aria-label="Remove criterion"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-missing"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
