export interface EvidenceMatch {
  exactQuote: string;
  startIndex: number;
  endIndex: number;
}

/**
 * Verifies that a quoted phrase exists inside the source text (exact match first,
 * then case-insensitive exact substring match returning the original source slice).
 * Never performs semantic guessing or paraphrase acceptance.
 */
export function findQuoteInText(
  sourceText: string,
  quote: string | null | undefined,
): EvidenceMatch | null {
  if (!quote) {
    return null;
  }

  const trimmed = quote.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const exactIndex = sourceText.indexOf(trimmed);
  if (exactIndex !== -1) {
    return {
      exactQuote: sourceText.slice(exactIndex, exactIndex + trimmed.length),
      startIndex: exactIndex,
      endIndex: exactIndex + trimmed.length,
    };
  }

  const lowerSource = sourceText.toLowerCase();
  const lowerQuote = trimmed.toLowerCase();
  const ciIndex = lowerSource.indexOf(lowerQuote);
  if (ciIndex !== -1) {
    return {
      exactQuote: sourceText.slice(ciIndex, ciIndex + trimmed.length),
      startIndex: ciIndex,
      endIndex: ciIndex + trimmed.length,
    };
  }

  return null;
}
