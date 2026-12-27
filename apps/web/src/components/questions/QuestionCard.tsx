import { Check, Pencil, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { CopyButton } from '@/components/common/CopyButton';
import { PriorityBadge } from '@/components/common/StatusBadges';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { ClientQuestion, PriorityLevel } from '@/types/domain';

export interface QuestionCardProps {
  question: ClientQuestion;
  relatedTitle: string | null;
  copied: boolean;
  onCopy: () => void;
  onUpdate: (patch: Pick<ClientQuestion, 'question' | 'reason' | 'priority'>) => void;
  onRemove: () => void;
}

export function QuestionCard({
  question,
  relatedTitle,
  copied,
  onCopy,
  onUpdate,
  onRemove,
}: QuestionCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [text, setText] = useState(question.question);
  const [reason, setReason] = useState(question.reason);
  const [priority, setPriority] = useState<PriorityLevel>(question.priority);

  function handleSave() {
    if (!text.trim()) return;
    onUpdate({
      question: text.trim(),
      reason: reason.trim() || 'Clarification needed before scoping is finalized.',
      priority,
    });
    setIsEditing(false);
  }

  function handleCancel() {
    setText(question.question);
    setReason(question.reason);
    setPriority(question.priority);
    setIsEditing(false);
  }

  function handleDelete() {
    if (window.confirm('Delete this clarification question?')) {
      onRemove();
    }
  }

  return (
    <article className="rounded-md border border-border bg-card p-4">
      {isEditing ? (
        <div className="space-y-3">
          <div>
            <label
              htmlFor={`q-text-${question.id}`}
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Question
            </label>
            <Textarea
              id={`q-text-${question.id}`}
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={2}
              className="min-h-[68px]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor={`q-reason-${question.id}`}
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Reason for asking
              </label>
              <Textarea
                id={`q-reason-${question.id}`}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={2}
                className="min-h-[60px]"
              />
            </div>
            <div>
              <label
                htmlFor={`q-priority-${question.id}`}
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Priority
              </label>
              <select
                id={`q-priority-${question.id}`}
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

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleCancel}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </Button>
            <Button type="button" size="sm" onClick={handleSave} disabled={!text.trim()}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <PriorityBadge priority={question.priority} />
              {relatedTitle ? (
                <span className="text-xs text-muted-foreground">
                  Related: <span className="font-medium text-foreground">{relatedTitle}</span>
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsEditing(true)}
                aria-label="Edit question"
                className="h-8 w-8 p-0 text-muted-foreground"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleDelete}
                aria-label="Delete question"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-missing"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <CopyButton label="Copy" copied={copied} onCopy={onCopy} />
            </div>
          </div>

          <p className="text-sm font-medium leading-relaxed text-foreground">{question.question}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">Why we&apos;re asking:</span>{' '}
            {question.reason}
          </p>
        </div>
      )}
    </article>
  );
}
