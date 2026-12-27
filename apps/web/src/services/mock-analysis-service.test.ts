import { describe, expect, it } from 'vitest';
import { validateProjectRequest } from '@/lib/validation';
import {
  buildAgriAiMock,
  buildEcommerceMock,
  buildPortfolioMock,
  SAMPLE_PROJECT_PROMPTS,
} from '@/mocks';
import { createMockAnalysisService } from './mock-analysis-service';

describe('Request validation', () => {
  it('rejects empty and too-short requests', () => {
    expect(validateProjectRequest('').valid).toBe(false);
    expect(validateProjectRequest('   ').valid).toBe(false);
    expect(validateProjectRequest('Build an app').valid).toBe(false);
  });

  it('rejects overly long requests and accepts valid requests', () => {
    expect(validateProjectRequest('a'.repeat(15001)).valid).toBe(false);
    expect(
      validateProjectRequest('Build a website with product listings and delivery in two weeks.')
        .valid,
    ).toBe(true);
  });
});

describe('Mock analysis fixtures and service', () => {
  const service = createMockAnalysisService({ delayMs: 0 });

  it('provides three distinct project examples with exact verbatim evidence offsets', () => {
    const ecommerce = buildEcommerceMock('essential');
    const portfolio = buildPortfolioMock('essential');
    const agri = buildAgriAiMock('essential');

    expect(ecommerce.projectContext.businessDomain).not.toBe(
      portfolio.projectContext.businessDomain,
    );
    expect(portfolio.projectContext.businessDomain).not.toBe(agri.projectContext.businessDomain);
    expect(ecommerce.requirements.map((r) => r.title)).not.toEqual(
      portfolio.requirements.map((r) => r.title),
    );
    expect(portfolio.requirements.map((r) => r.title)).not.toEqual(
      agri.requirements.map((r) => r.title),
    );

    for (const fixture of [ecommerce, portfolio, agri]) {
      for (const req of fixture.requirements) {
        if (req.status === 'MISSING') {
          expect(req.evidence).toEqual([]);
        } else {
          expect(req.evidence.length).toBeGreaterThanOrEqual(1);
          for (const ev of req.evidence) {
            expect(fixture.originalRequest.slice(ev.startIndex, ev.endIndex)).toBe(ev.sourceQuote);
          }
        }
      }
    }
  });

  it('adds AI-labeled recommendations in deep analysis mode', async () => {
    const prompt = SAMPLE_PROJECT_PROMPTS[0]!.requestText;
    const essential = await service.analyze({ rawRequest: prompt, mode: 'essential' });
    const deep = await service.analyze({ rawRequest: prompt, mode: 'deep' });

    expect(deep.requirements.length).toBeGreaterThan(essential.requirements.length);
    expect(deep.requirements.some((r) => r.origin === 'ai_recommendation')).toBe(true);
    expect(essential.requirements.some((r) => r.origin === 'ai_recommendation')).toBe(false);
  });

  it('preserves custom request wording verbatim and never fabricates highlights', async () => {
    const customText = 'Create an internal HR onboarding checklist portal for a 20-person team.';
    const result = await service.analyze({ rawRequest: customText, mode: 'essential' });

    expect(result.originalRequest).toBe(customText);
    for (const req of result.requirements) {
      expect(req.evidence).toEqual([]);
      expect(req.status).toBe('MISSING');
    }
  });

  it('returns an isolated clone so mutations do not affect fixture state', async () => {
    const prompt = SAMPLE_PROJECT_PROMPTS[1]!.requestText;
    const first = await service.analyze({ rawRequest: prompt, mode: 'essential' });
    first.brief.budget.content = 'MUTATED VALUE';

    const second = await service.analyze({ rawRequest: prompt, mode: 'essential' });
    expect(second.brief.budget.content).not.toBe('MUTATED VALUE');
  });

  it('throws on simulated service failure', async () => {
    const failingService = createMockAnalysisService({
      delayMs: 0,
      shouldFail: true,
      failureMessage: 'Mock network error',
    });

    await expect(
      failingService.analyze({
        rawRequest: SAMPLE_PROJECT_PROMPTS[0]!.requestText,
        mode: 'essential',
      }),
    ).rejects.toThrow('Mock network error');
  });
});
