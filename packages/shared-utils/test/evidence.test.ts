import { describe, expect, it } from 'vitest';
import { computeSourceFingerprint, findAllQuotesInText, findQuoteInText } from '../src/evidence.js';

const PORTFOLIO_REQUEST =
  'I need a personal portfolio website to showcase my projects, skills and contact information. I want a clean and modern design that works on mobile and desktop.';

describe('findQuoteInText — verbatim evidence verification', () => {
  it('matches exact, case-insensitive, wrapped, punctuated, and whitespace-varied excerpts', () => {
    const cases = [
      'clean and modern design',
      'Clean and Modern Design',
      '"clean and modern design"',
      '“clean and modern design”',
      "'clean and modern design.'",
      '  clean  and\n\tmodern\u00A0design,  ',
    ];

    for (const candidate of cases) {
      const match = findQuoteInText(PORTFOLIO_REQUEST, candidate);
      expect(match, `expected match for ${JSON.stringify(candidate)}`).not.toBeNull();
      expect(match?.exactQuote).toBe('clean and modern design');
      expect(PORTFOLIO_REQUEST.slice(match!.startIndex, match!.endIndex)).toBe(
        'clean and modern design',
      );
    }
  });

  it('normalizes Unicode smart quotes and dashes while returning the exact original slice', () => {
    const source = 'Users want a “fast–loading” experience with client’s feedback.';
    const match = findQuoteInText(source, '"fast-loading" experience with client\'s feedback');
    expect(match).not.toBeNull();
    expect(match?.exactQuote).toBe('“fast–loading” experience with client’s feedback');
  });

  it('strictly rejects paraphrases, omitted words, symbol substitutions, and fabricated quotes', () => {
    const rejected = [
      'sleek contemporary UI',
      'clean modern design',
      'clean & modern design',
      'e-commerce checkout flow',
      'mobile-first React app',
      '',
      '   ',
    ];

    for (const candidate of rejected) {
      expect(
        findQuoteInText(PORTFOLIO_REQUEST, candidate),
        `expected rejection for ${JSON.stringify(candidate)}`,
      ).toBeNull();
    }
  });

  it('finds all non-overlapping occurrences deterministically with exact slices', () => {
    const repeated = 'Fast loading matters. Every page should be fast loading on mobile.';
    const matches = findAllQuotesInText(repeated, 'fast loading');
    expect(matches).toHaveLength(2);
    expect(matches[0]?.exactQuote).toBe('Fast loading');
    expect(matches[1]?.exactQuote).toBe('fast loading');
    expect(repeated.slice(matches[0]!.startIndex, matches[0]!.endIndex)).toBe('Fast loading');
    expect(repeated.slice(matches[1]!.startIndex, matches[1]!.endIndex)).toBe('fast loading');
  });

  it('computes deterministic source fingerprints that change when content changes', () => {
    const fp1 = computeSourceFingerprint(PORTFOLIO_REQUEST);
    const fp2 = computeSourceFingerprint(PORTFOLIO_REQUEST);
    const fp3 = computeSourceFingerprint(`${PORTFOLIO_REQUEST} Add a blog.`);
    expect(fp1).toBe(fp2);
    expect(fp1).not.toBe(fp3);
    expect(fp1.startsWith('fnv1a-')).toBe(true);
  });
});
