import { useCallback, useEffect, useRef, useState } from 'react';

export function useClipboard(resetDelayMs = 2000) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const copy = useCallback(
    async (text: string, key = 'default'): Promise<boolean> => {
      setError(null);
      try {
        if (!navigator.clipboard?.writeText) {
          throw new Error('Clipboard API is not available in this browser.');
        }
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }
        timeoutRef.current = setTimeout(() => {
          setCopiedKey((current) => (current === key ? null : current));
        }, resetDelayMs);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to copy to clipboard.');
        return false;
      }
    },
    [resetDelayMs],
  );

  return {
    copiedKey,
    error,
    copy,
    isCopied: (key = 'default') => copiedKey === key,
  };
}
