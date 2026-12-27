import { Check, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { ArtifactLabelBadge, PriorityBadge } from '@/components/common/StatusBadges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { Deliverable, PriorityLevel } from '@/types/domain';

export interface DeliverableItemRowProps {
  deliverable: Deliverable;
  relatedTitle: string | null;
  onToggle: () => void;
  onUpdate: (patch: Pick<Deliverable, 'title' | 'description' | 'priority'>) => void;
  onRemove: () => void;
}

export function DeliverableItemRow({
  deliverable,
  relatedTitle,
  onToggle,
  onUpdate,
  onRemove,
}: DeliverableItemRowProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(deliverable.title);
  const [description, setDescription] = useState(deliverable.description);
  const [priority, setPriority] = useState<PriorityLevel>(deliverable.priority);

  const isComplete = deliverable.status === 'complete';

  function handleSave() {
    if (!title.trim()) return;
    onUpdate({
      title: title.trim(),
      description: description.trim(),
      priority,
    });
    setIsEditing(false);
  }

  function handleCancel() {
    setTitle(deliverable.title);
    setDescription(deliverable.description);
    setPriority(deliverable.priority);
    setIsEditing(false);
  }

  function handleRemove() {
    if (window.confirm(`Remove deliverable "${deliverable.title}"?`)) {
      onRemove();
    }
  }

  return (
    <div
      className={cn(
        'rounded-md border border-border bg-card p-4 transition-colors',
        isComplete && 'bg-background/80',
      )}
    >
      {isEditing ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor={`del-title-${deliverable.id}`}
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Title
              </label>
              <Input
                id={`del-title-${deliverable.id}`}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div>
              <label
                htmlFor={`del-priority-${deliverable.id}`}
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Priority
              </label>
              <select
                id={`del-priority-${deliverable.id}`}
                value={priority}
                onChange={(event) => setPriority(event.target.value as PriorityLevel)}
                className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor={`del-desc-${deliverable.id}`}
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Description
            </label>
            <Textarea
              id={`del-desc-${deliverable.id}`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              className="min-h-[72px]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleCancel}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </Button>
            <Button type="button" size="sm" onClick={handleSave} disabled={!title.trim()}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            id={`del-check-${deliverable.id}`}
            checked={isComplete}
            onChange={onToggle}
            aria-label={`Mark ${deliverable.title} as ${isComplete ? 'pending' : 'complete'}`}
            className="mt-1 h-4 w-4 rounded-sm accent-primary"
          />

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor={`del-check-${deliverable.id}`}
                className={cn(
                  'cursor-pointer text-sm font-semibold',
                  isComplete ? 'line-through text-muted-foreground' : 'text-foreground',
                )}
              >
                {deliverable.title}
              </label>
              <PriorityBadge priority={deliverable.priority} />
              <ArtifactLabelBadge label={deliverable.sourceLabel} />
              {deliverable.isManual ? (
                <span className="rounded-sm border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  Manual
                </span>
              ) : null}
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">
              {deliverable.description || 'No description provided.'}
            </p>

            {relatedTitle ? (
              <p className="text-[11px] text-muted-foreground">
                Related requirement:{' '}
                <span className="font-medium text-foreground">{relatedTitle}</span>
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsEditing(true)}
              aria-label={`Edit ${deliverable.title}`}
              className="h-8 w-8 p-0 text-muted-foreground"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            {deliverable.isManual ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRemove}
                aria-label={`Remove ${deliverable.title}`}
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
