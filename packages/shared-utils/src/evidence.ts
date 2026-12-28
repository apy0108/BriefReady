export interface EvidenceMatch {
  exactQuote: string;
  startIndex: number;
  endIndex: number;
}

interface NormalizedTextWithOffsets {
  text: string;
  origStarts: number[];
  origEnds: number[];
}

const SINGLE_QUOTE_RE = /[\u2018\u2019\u201A\u201B]/g;
const DOUBLE_QUOTE_RE = /[\u201C\u201D\u201E\u201F]/g;
const DASH_RE = /[\u2010-\u2015\u2212]/g;
const WHITESPACE_CHAR_RE = /[\s\u00A0\u200B-\u200D\uFEFF]/;

/**
 * Strips matching or stray outer wrapping quotation marks and outer sentence
 * punctuation from a candidate quote without altering interior characters.
 */
function stripOuterQuoteAndPunctuation(raw: string): string {
  let value = raw.trim();

  // Strip wrapping quotes repeatedly (e.g. `"\"clean and modern design\""` or `“...”`).
  for (let i = 0; i < 3; i += 1) {
    const next = value
      .replace(/^["'`\u2018\u2019\u201C\u201D]+/, '')
      .replace(/["'`\u2018\u2019\u201C\u201D]+$/, '')
      .trim();
    if (next === value) break;
    value = next;
  }

  // Strip leading/trailing minor punctuation added by LLM formatting (e.g. trailing period/comma).
  return value.replace(/^[,;:.\u2026]+/, '').replace(/[,;:!?.]+$/, '').trim();
}

function normalizeChar(ch: string): string {
  return ch
    .normalize('NFC')
    .replace(SINGLE_QUOTE_RE, "'")
    .replace(DOUBLE_QUOTE_RE, '"')
    .replace(DASH_RE, '-')
    .toLowerCase();
}

/**
 * Builds a lowercased, whitespace-collapsed, Unicode-quote/dash-normalized copy of text
 * while keeping exact UTF-16 start/end offset maps back to the original source string.
 */
function normalizeWithOffsets(input: string): NormalizedTextWithOffsets {
  let text = '';
  const origStarts: number[] = [];
  const origEnds: number[] = [];
  let pendingSpaceStart = -1;
  let pendingSpaceEnd = -1;

  for (let i = 0; i < input.length; i += 1) {
    const codePoint = input.codePointAt(i);
    const charLen = codePoint !== undefined && codePoint > 0xffff ? 2 : 1;
    const rawChar = input.slice(i, i + charLen);
    const start = i;
    const end = i + charLen;
    if (charLen === 2) {
      i += 1;
    }

    if (WHITESPACE_CHAR_RE.test(rawChar)) {
      if (text.length > 0) {
        if (pendingSpaceStart === -1) {
          pendingSpaceStart = start;
        }
        pendingSpaceEnd = end;
      }
      continue;
    }

    if (pendingSpaceStart !== -1) {
      text += ' ';
      origStarts.push(pendingSpaceStart);
      origEnds.push(pendingSpaceEnd);
      pendingSpaceStart = -1;
      pendingSpaceEnd = -1;
    }

    const normalized = normalizeChar(rawChar);
    for (let j = 0; j < normalized.length; j += 1) {
      text += normalized[j];
      origStarts.push(start);
      origEnds.push(end);
    }
  }

  return { text, origStarts, origEnds };
}

function tryExactAndNormalizedMatch(
  sourceText: string,
  normSource: NormalizedTextWithOffsets,
  candidate: string,
): EvidenceMatch | null {
  if (candidate.length === 0) {
    return null;
  }

  const exactIndex = sourceText.indexOf(candidate);
  if (exactIndex !== -1) {
    return {
      exactQuote: sourceText.slice(exactIndex, exactIndex + candidate.length),
      startIndex: exactIndex,
      endIndex: exactIndex + candidate.length,
    };
  }

  const normCandidate = normalizeWithOffsets(candidate).text;
  if (normCandidate.length === 0) {
    return null;
  }

  const matchIndex = normSource.text.indexOf(normCandidate);
  if (matchIndex !== -1) {
    const origStart = normSource.origStarts[matchIndex];
    const origEnd = normSource.origEnds[matchIndex + normCandidate.length - 1];
    if (origStart !== undefined && origEnd !== undefined) {
      return {
        exactQuote: sourceText.slice(origStart, origEnd),
        startIndex: origStart,
        endIndex: origEnd,
      };
    }
  }

  return null;
}

/**
 * Verifies that a quoted phrase exists verbatim inside the source text.
 * Supports:
 * 1. Exact substring match.
 * 2. Case-insensitive, whitespace-collapsed, Unicode quote/dash normalized match
 *    returning the exact original source slice and UTF-16 offsets.
 * 3. Outer wrapping quote/punctuation stripping on the candidate quote.
 *
 * Strictly rejects paraphrases, synonyms, omitted words, and fabricated text.
 */
export function findQuoteInText(
  sourceText: string,
  quote: string | null | undefined,
): EvidenceMatch | null {
  if (!sourceText || !quote) {
    return null;
  }

  const trimmed = quote.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const normSource = normalizeWithOffsets(sourceText);

  const directMatch = tryExactAndNormalizedMatch(sourceText, normSource, trimmed);
  if (directMatch) {
    return directMatch;
  }

  const stripped = stripOuterQuoteAndPunctuation(trimmed);
  if (stripped.length > 0 && stripped !== trimmed) {
    return tryExactAndNormalizedMatch(sourceText, normSource, stripped);
  }

  return null;
}

/**
 * Finds all non-overlapping occurrences of a quoted phrase inside sourceText,
 * returning exact unmodified slices and UTF-16 character offsets in deterministic order.
 */
export function findAllQuotesInText(
  sourceText: string,
  quote: string | null | undefined,
): EvidenceMatch[] {
  if (!sourceText || !quote) {
    return [];
  }

  const trimmed = quote.trim();
  if (trimmed.length === 0) {
    return [];
  }

  const matches: EvidenceMatch[] = [];
  const normSource = normalizeWithOffsets(sourceText);

  const searchNormalized = (candidate: string): EvidenceMatch[] => {
    const found: EvidenceMatch[] = [];
    const normCandidate = normalizeWithOffsets(candidate).text;
    if (normCandidate.length === 0) return found;

    let cursor = 0;
    while (cursor <= normSource.text.length - normCandidate.length) {
      const idx = normSource.text.indexOf(normCandidate, cursor);
      if (idx === -1) break;

      const origStart = normSource.origStarts[idx];
      const origEnd = normSource.origEnds[idx + normCandidate.length - 1];
      if (origStart !== undefined && origEnd !== undefined) {
        found.push({
          exactQuote: sourceText.slice(origStart, origEnd),
          startIndex: origStart,
          endIndex: origEnd,
        });
      }
      cursor = idx + normCandidate.length;
    }
    return found;
  };

  matches.push(...searchNormalized(trimmed));
  if (matches.length > 0) {
    return matches;
  }

  const stripped = stripOuterQuoteAndPunctuation(trimmed);
  if (stripped.length > 0 && stripped !== trimmed) {
    return searchNormalized(stripped);
  }

  return [];
}

/**
 * Pure, synchronous, deterministic content fingerprint (64-bit dual FNV-1a hex)
 * safe across Cloudflare Workers, Node.js, and browsers with zero external deps.
 * Used to detect stale verification audit reports when the original request changes.
 */
export function computeSourceFingerprint(content: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;

  for (let i = 0; i < content.length; i += 1) {
    const code = content.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code ^ ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }

  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `fnv1a-${part1}${part2}-${content.length}`;
}
