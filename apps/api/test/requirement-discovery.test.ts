import { apiErrorResponseSchema, requirementDiscoveryResponseSchema } from '@briefready/schemas';
import type { DiscoveredRequirement, ProjectContext } from '@briefready/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/index.js';
import { type LLMProvider, LLMProviderError } from '../src/providers/llm/llm-provider.interface.js';

function makeContext(overrides: Partial<ProjectContext> = {}): ProjectContext {
  return {
    projectTitle: 'Sample Project',
    projectType: 'Web application',
    domain: 'General',
    subdomain: null,
    primaryObjective: {
      description: 'Deliver the described project.',
      problemAddressed: null,
      intendedOutcome: null,
      basis: 'inferred',
      evidence: null,
    },
    targetUsers: [],
    secondaryUsers: [],
    stakeholders: [],
    primaryWorkflows: [],
    coreConcepts: [],
    projectCharacteristics: [],
    contextualConsiderations: [],
    unknowns: [],
    ...overrides,
  };
}

function makeReq(overrides: Partial<DiscoveredRequirement> = {}): DiscoveredRequirement {
  return {
    id: 'R1',
    title: 'Sample Requirement',
    description: 'Clarify this requirement before build.',
    category: 'Scope',
    requirementType: 'functional',
    status: 'missing',
    basis: 'inferred',
    evidence: null,
    reasoning: 'Not specified in the client request.',
    importance: 'high',
    decisionNeeded: true,
    dependencies: [],
    suggestedApproach: null,
    ...overrides,
  };
}

function makeProvider(
  rawText: string,
  spy?: LLMProvider['generateStructuredJson'],
): LLMProvider {
  return {
    name: 'mock-gemini',
    model: 'gemini-helium',
    generateStructuredJson:
      spy ??
      vi.fn<LLMProvider['generateStructuredJson']>().mockResolvedValue({
        rawText,
        provider: 'mock-gemini',
        model: 'gemini-helium',
      }),
  };
}

describe('POST /api/requirement-discovery — domain test cases', () => {
  it('Case 1: Architecture Portfolio discovers confirmed, unclear, and missing items with dependencies', async () => {
    const request =
      'I need a minimalist portfolio website with a project gallery and contact form.';
    const raw = {
      discoveredRequirements: [
        makeReq({
          id: 'r-gallery',
          title: 'Project gallery',
          status: 'confirmed',
          basis: 'explicit',
          evidence: { quote: 'project gallery', source: 'original_request' },
          reasoning: 'Explicitly requested.',
          decisionNeeded: false,
        }),
        makeReq({
          id: 'r-form',
          title: 'Contact form',
          status: 'confirmed',
          basis: 'explicit',
          evidence: { quote: 'contact form', source: 'original_request' },
          reasoning: 'Explicitly requested.',
          decisionNeeded: false,
        }),
        makeReq({ id: 'r-content', title: 'Project content', requirementType: 'content' }),
        makeReq({
          id: 'r-cms',
          title: 'Content management decision',
          dependencies: ['r-content'],
        }),
        makeReq({ id: 'r-routing', title: 'Contact routing', requirementType: 'integration' }),
        makeReq({ id: 'r-design', title: 'Design references', category: 'Visual Design' }),
        makeReq({
          id: 'r-perf',
          title: 'Performance expectations',
          requirementType: 'non_functional',
          category: 'Performance',
        }),
      ],
      importantDecisions: ['Should projects be editable via a CMS?'],
      dependencyInsights: [
        {
          fromId: 'r-cms',
          toId: 'r-content',
          relationship: 'CMS selection depends on content update workflow.',
          isSuggested: true,
        },
      ],
    };

    const app = createApp({ llmProvider: makeProvider(JSON.stringify(raw)) });
    const res = await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: request,
        projectContext: makeContext({ projectTitle: 'Architect Portfolio' }),
        analysisMode: 'essential',
      }),
    });

    expect(res.status).toBe(200);
    const parsed = requirementDiscoveryResponseSchema.parse(await res.json());
    expect(parsed.data.discoverySummary).toEqual({
      totalRequirements: 7,
      confirmed: 2,
      unclear: 0,
      missing: 5,
    });
    expect(parsed.data.dependencyInsights[0]?.isSuggested).toBe(true);
  });

  it('Case 2: E-commerce store keeps payments, shipping, and inventory as missing (not confirmed)', async () => {
    const request = 'I want an online store to sell handmade products.';
    const raw = {
      discoveredRequirements: [
        makeReq({
          id: 'e1',
          title: 'Online storefront for handmade products',
          status: 'confirmed',
          basis: 'explicit',
          evidence: { quote: 'online store to sell handmade products', source: 'original_request' },
          decisionNeeded: false,
        }),
        makeReq({ id: 'e2', title: 'Payment processing', status: 'missing', evidence: null }),
        makeReq({ id: 'e3', title: 'Shipping workflow', status: 'missing', evidence: null }),
        makeReq({ id: 'e4', title: 'Inventory tracking', status: 'missing', evidence: null }),
      ],
      importantDecisions: ['Confirm payment gateway, shipping zones, and stock tracking needs.'],
      dependencyInsights: [],
    };

    const app = createApp({ llmProvider: makeProvider(JSON.stringify(raw)) });
    const res = await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: request,
        projectContext: makeContext({ domain: 'Handmade Retail' }),
        analysisMode: 'essential',
      }),
    });

    const parsed = requirementDiscoveryResponseSchema.parse(await res.json());
    const byTitle = new Map(parsed.data.discoveredRequirements.map((r) => [r.title, r]));
    expect(byTitle.get('Payment processing')?.status).toBe('missing');
    expect(byTitle.get('Shipping workflow')?.status).toBe('missing');
    expect(byTitle.get('Inventory tracking')?.status).toBe('missing');
  });

  it('Case 3: Agricultural AI platform discovers AI, validation, and data handling areas', async () => {
    const request =
      'Build an AI application where farmers upload crop images to identify diseases and receive treatment recommendations.';
    const raw = {
      discoveredRequirements: [
        makeReq({
          id: 'a1',
          title: 'Image upload',
          status: 'confirmed',
          basis: 'explicit',
          evidence: { quote: 'upload crop images', source: 'original_request' },
          decisionNeeded: false,
        }),
        makeReq({ id: 'a2', title: 'Image processing', status: 'missing' }),
        makeReq({
          id: 'a3',
          title: 'Disease identification',
          status: 'unclear',
          basis: 'explicit',
          evidence: { quote: 'identify diseases', source: 'original_request' },
        }),
        makeReq({ id: 'a4', title: 'Recommendation sources', requirementType: 'content' }),
        makeReq({ id: 'a5', title: 'Expert validation', requirementType: 'responsibility' }),
        makeReq({ id: 'a6', title: 'Data handling & privacy', requirementType: 'operational' }),
        makeReq({ id: 'a7', title: 'Model reliability', requirementType: 'non_functional' }),
      ],
      importantDecisions: ['Confirm crop scope and agronomist validation policy.'],
      dependencyInsights: [],
    };

    const app = createApp({ llmProvider: makeProvider(JSON.stringify(raw)) });
    const res = await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: request,
        projectContext: makeContext({ domain: 'Agriculture' }),
        analysisMode: 'deep',
      }),
    });

    expect(res.status).toBe(200);
    const parsed = requirementDiscoveryResponseSchema.parse(await res.json());
    expect(parsed.data.discoverySummary).toEqual({
      totalRequirements: 7,
      confirmed: 1,
      unclear: 1,
      missing: 5,
    });
  });

  it('Case 4: Task management platform for small teams discovers open workflow decisions', async () => {
    const request = 'Build a task management platform for small teams.';
    const raw = {
      discoveredRequirements: [
        makeReq({
          id: 't1',
          title: 'Team task tracking',
          status: 'unclear',
          basis: 'explicit',
          evidence: {
            quote: 'task management platform for small teams',
            source: 'original_request',
          },
        }),
        makeReq({ id: 't2', title: 'Workflow model (Kanban vs. list)', status: 'missing' }),
      ],
      importantDecisions: ['Confirm task statuses, roles, and notification channels.'],
      dependencyInsights: [],
    };

    const app = createApp({ llmProvider: makeProvider(JSON.stringify(raw)) });
    const res = await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: request,
        projectContext: makeContext({ domain: 'Team Productivity' }),
        analysisMode: 'essential',
      }),
    });

    expect(res.status).toBe(200);
    expect(requirementDiscoveryResponseSchema.safeParse(await res.json()).success).toBe(true);
  });

  it('Case 5: Unfamiliar project domain accepts free-form custom categories', async () => {
    const request = 'Create a community spore-exchange ledger for urban rooftop mushroom growers.';
    const raw = {
      discoveredRequirements: [
        makeReq({
          id: 'u1',
          title: 'Spore exchange ledger',
          category: 'Mycology Exchange Governance',
          status: 'confirmed',
          basis: 'explicit',
          evidence: { quote: 'spore-exchange ledger', source: 'original_request' },
          decisionNeeded: false,
        }),
        makeReq({
          id: 'u2',
          title: 'Contamination reporting policy',
          category: 'Grower Trust & Safety',
          status: 'missing',
        }),
      ],
      importantDecisions: ['Clarify verification of donor cultures.'],
      dependencyInsights: [],
    };

    const app = createApp({ llmProvider: makeProvider(JSON.stringify(raw)) });
    const res = await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: request,
        projectContext: makeContext({ domain: 'Urban Mycology' }),
        analysisMode: 'essential',
      }),
    });

    expect(res.status).toBe(200);
    const parsed = requirementDiscoveryResponseSchema.parse(await res.json());
    expect(parsed.data.discoveredRequirements[0]?.category).toBe('Mycology Exchange Governance');
  });
});

describe('POST /api/requirement-discovery — integrity, validation & error handling', () => {
  const validBody = {
    originalRequest: 'Build a minimalist website with fast loading and a contact form.',
    projectContext: makeContext(),
    analysisMode: 'essential' as const,
  };

  it('downgrades unverified quotes, strips evidence on missing items, deduplicates, and removes circular/dangling dependencies', async () => {
    const raw = {
      discoveredRequirements: [
        makeReq({
          id: 'x1',
          title: 'Contact form',
          status: 'confirmed',
          basis: 'explicit',
          evidence: { quote: 'contact form', source: 'original_request' },
          dependencies: ['x2', 'missing-id', 'x1'],
        }),
        makeReq({
          id: 'x1-dup',
          title: '  contact form  ',
          status: 'missing',
          evidence: { quote: 'fabricated', source: 'original_request' },
        }),
        makeReq({
          id: 'x2',
          title: 'Enterprise SSO',
          status: 'confirmed',
          basis: 'explicit',
          evidence: { quote: 'SAML 2.0 single sign-on', source: 'original_request' },
          dependencies: ['x1'], // creates cycle with x1 -> x2
        }),
      ],
      importantDecisions: ['Confirm contact routing.', 'Confirm contact routing.'],
      dependencyInsights: [
        { fromId: 'x1', toId: 'x2', relationship: 'Cycle link', isSuggested: true },
        { fromId: 'x1', toId: 'ghost', relationship: 'Invalid target', isSuggested: true },
      ],
    };

    const app = createApp({ llmProvider: makeProvider(JSON.stringify(raw)) });
    const res = await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validBody),
    });

    expect(res.status).toBe(200);
    const parsed = requirementDiscoveryResponseSchema.parse(await res.json());
    expect(parsed.data.meta.duplicatesRemoved).toBe(1);
    expect(parsed.data.meta.unverifiedEvidenceDowngrades).toBe(1);
    expect(parsed.data.meta.circularDependenciesRemoved).toBe(1);
    expect(parsed.data.meta.invalidDependenciesRemoved).toBe(2);
    expect(parsed.data.discoveredRequirements).toHaveLength(2);
    expect(parsed.data.discoveredRequirements[1]?.status).toBe('missing');
    expect(parsed.data.discoveredRequirements[1]?.evidence).toBeNull();
    expect(parsed.data.importantDecisions).toEqual(['Confirm contact routing.']);
    expect(parsed.data.discoveryWarnings.length).toBeGreaterThanOrEqual(3);
  });

  it('rejects invalid status, invalid requirementType, and malformed JSON from LLM', async () => {
    const cases = [
      'not-json',
      JSON.stringify({
        discoveredRequirements: [makeReq({ status: 'approved' as never })],
        importantDecisions: [],
        dependencyInsights: [],
      }),
      JSON.stringify({
        discoveredRequirements: [makeReq({ requirementType: 'magic' as never })],
        importantDecisions: [],
        dependencyInsights: [],
      }),
    ];

    for (const rawText of cases) {
      const app = createApp({ llmProvider: makeProvider(rawText) });
      const res = await app.request('/api/requirement-discovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validBody),
      });
      expect(res.status).toBe(502);
      expect(apiErrorResponseSchema.safeParse(await res.json()).success).toBe(true);
    }
  });

  it('handles empty discovery result cleanly', async () => {
    const app = createApp({
      llmProvider: makeProvider(
        JSON.stringify({
          discoveredRequirements: [],
          importantDecisions: [],
          dependencyInsights: [],
        }),
      ),
    });

    const res = await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validBody),
    });

    expect(res.status).toBe(200);
    const parsed = requirementDiscoveryResponseSchema.parse(await res.json());
    expect(parsed.data.discoverySummary).toEqual({
      totalRequirements: 0,
      confirmed: 0,
      unclear: 0,
      missing: 0,
    });
  });

  it('passes MAX_TOKENS error from provider cleanly as 502 LLM_INCOMPLETE_RESPONSE', async () => {
    const failingProvider: LLMProvider = {
      name: 'mock-gemini',
      model: 'gemini-helium',
      generateStructuredJson: vi.fn().mockRejectedValue(
        new LLMProviderError({
          code: 'LLM_INCOMPLETE_RESPONSE',
          message: 'The AI response was incomplete. Please try again.',
          statusCode: 502,
          retryable: false,
        }),
      ),
    };

    const app = createApp({ llmProvider: failingProvider });
    const res = await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validBody),
    });

    expect(res.status).toBe(502);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'LLM_INCOMPLETE_RESPONSE',
    );
  });

  it('uses distinct token budgets and mode instructions for Essential vs. Deep Analysis', async () => {
    const spy = vi.fn().mockResolvedValue({
      rawText: JSON.stringify({
        discoveredRequirements: [],
        importantDecisions: [],
        dependencyInsights: [],
      }),
      provider: 'mock-gemini',
      model: 'gemini-helium',
    });

    const app = createApp({ llmProvider: makeProvider('', spy) });

    await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validBody, analysisMode: 'essential' }),
    });
    expect(spy.mock.calls[0]?.[0].maxOutputTokens).toBe(4096);
    expect(spy.mock.calls[0]?.[0].systemInstruction).toContain('ESSENTIAL ANALYSIS MODE');

    await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validBody, analysisMode: 'deep' }),
    });
    expect(spy.mock.calls[1]?.[0].maxOutputTokens).toBe(6144);
    expect(spy.mock.calls[1]?.[0].systemInstruction).toContain('DEEP ANALYSIS MODE');
  });

  it('validates and deterministically verifies optional contradictions and risksAndConstraints', async () => {
    const request =
      'Build a simple one-page site with full multi-vendor marketplace checkout, delivered in 3 days.';
    const raw = {
      discoveredRequirements: [
        makeReq({
          id: 'r1',
          title: 'Multi-vendor checkout',
          status: 'unclear',
          basis: 'explicit',
          evidence: { quote: 'multi-vendor marketplace checkout', source: 'original_request' },
        }),
      ],
      importantDecisions: ['Confirm actual scope vs. delivery timeline.'],
      dependencyInsights: [],
      contradictions: [
        {
          id: 'tmp-c1',
          title: 'Simple scope vs. marketplace complexity',
          description: 'Request asks for a simple one-page site and a multi-vendor marketplace.',
          evidenceQuotes: [
            'simple one-page site',
            'fabricated quote that is not in request',
            'delivered in 3 days',
          ],
          severity: 'high',
          resolutionNeeded: 'Confirm MVP scope and realistic schedule.',
        },
      ],
      risksAndConstraints: [
        {
          id: 'tmp-r1',
          title: 'Compressed 3-day schedule',
          kind: 'constraint',
          description: 'Three days is unusually tight for payment and vendor workflows.',
          severity: 'high',
          basis: 'explicit',
          evidence: { quote: 'delivered in 3 days', source: 'original_request' },
          mitigationSuggestion: 'Phase delivery into MVP and later releases.',
        },
        {
          id: 'tmp-r2',
          title: 'Unverified regulatory risk',
          kind: 'risk',
          description: 'Potential payment compliance review.',
          severity: 'medium',
          basis: 'explicit',
          evidence: { quote: 'PCI-DSS Level 1 audit', source: 'original_request' },
          mitigationSuggestion: 'Check with payment provider.',
        },
      ],
    };

    const app = createApp({ llmProvider: makeProvider(JSON.stringify(raw)) });
    const res = await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: request,
        projectContext: makeContext(),
        analysisMode: 'deep',
      }),
    });

    expect(res.status).toBe(200);
    const parsed = requirementDiscoveryResponseSchema.parse(await res.json());
    expect(parsed.data.contradictions).toHaveLength(1);
    expect(parsed.data.contradictions?.[0]?.id).toBe('CON-001');
    expect(parsed.data.contradictions?.[0]?.evidenceQuotes).toEqual([
      'simple one-page site',
      'delivered in 3 days',
    ]);
    expect(parsed.data.risksAndConstraints).toHaveLength(2);
    expect(parsed.data.risksAndConstraints?.[0]?.id).toBe('RSK-001');
    expect(parsed.data.risksAndConstraints?.[0]?.evidence?.quote).toBe('delivered in 3 days');
    expect(parsed.data.risksAndConstraints?.[1]?.id).toBe('RSK-002');
    expect(parsed.data.risksAndConstraints?.[1]?.basis).toBe('inferred');
    expect(parsed.data.risksAndConstraints?.[1]?.evidence).toBeNull();
    expect(parsed.data.meta.unverifiedEvidenceDowngrades).toBe(2);
  });
});
