import type { Evidence } from '@/types/domain';

/**
 * Computes exact character offsets for a verbatim source quote inside the original request.
 * Throws during fixture creation if a quote is not found verbatim, preventing fabricated highlights.
 */
export function exactEvidence(originalRequest: string, quote: string): Evidence[] {
  const startIndex = originalRequest.indexOf(quote);
  if (startIndex === -1) {
    throw new Error(`Mock fixture quote not found verbatim in originalRequest: "${quote}"`);
  }
  return [
    {
      sourceQuote: quote,
      startIndex,
      endIndex: startIndex + quote.length,
    },
  ];
}
