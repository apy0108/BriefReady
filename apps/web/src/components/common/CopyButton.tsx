import { Check, Copy } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';

export interface CopyButtonProps extends Omit<ButtonProps, 'onClick'> {
  label?: string;
  copiedLabel?: string;
  copied: boolean;
  onCopy: () => void;
}

export function CopyButton({
  label = 'Copy',
  copiedLabel = 'Copied',
  copied,
  onCopy,
  variant = 'outline',
  size = 'sm',
  ...props
}: CopyButtonProps) {
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={onCopy}
      aria-live="polite"
      {...props}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-confirmed" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{copied ? copiedLabel : label}</span>
    </Button>
  );
}
