import {
  apiErrorResponseSchema,
  PROJECT_REQUEST_MAX_LENGTH,
  projectUnderstandingResponseSchema,
} from '@briefready/schemas';
import type { ProjectContext } from '@briefready/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/index.js';
import type { LLMProvider } from '../src/providers/llm/llm-provider.interface.js';

function makeContext(overrides: Partial<ProjectContext>): ProjectContext {
  return {
    projectTitle: 'Sample Project',
    projectType: 'Web application',
    domain: 'General',
    subdomain: null,
    primaryObjective: {
      description: 'Deliver the described application.',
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

function makeMockProvider(rawText: string): LLMProvider {
  return {
    name: 'mock-gemini',
    model: 'gemini-3.8-flash',
    generateStructuredJson: vi.fn().mockResolvedValue({
      rawText,
      provider: 'mock-gemini',
      model: 'gemini-3.8-flash',
    }),
  };
}

describe('POST /api/project-understanding — validation & errors', () => {
  it('rejects empty, whitespace-only, over-length, and invalid mode requests', async () => {
    const provider = makeMockProvider('{}');
    const app = createApp({ llmProvider: provider });

    for (const payload of [
      { projectRequest: '', analysisMode: 'essential' },
      { projectRequest: '     ', analysisMode: 'essential' },
      { projectRequest: 'a'.repeat(PROJECT_REQUEST_MAX_LENGTH + 1), analysisMode: 'essential' },
      { projectRequest: 'Build a valid application request here', analysisMode: 'invalid-mode' },
    ]) {
      const res = await app.request('/api/project-understanding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      expect(res.status).toBe(400);
      expect(apiErrorResponseSchema.safeParse(await res.json()).success).toBe(true);
    }

    expect(provider.generateStructuredJson).not.toHaveBeenCalled();
  });

  it('rejects malformed JSON and non-JSON content types', async () => {
    const app = createApp({ llmProvider: makeMockProvider('{}') });

    const nonJson = await app.request('/api/project-understanding', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'hello',
    });
    expect(nonJson.status).toBe(415);

    const badJson = await app.request('/api/project-understanding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid',
    });
    expect(badJson.status).toBe(400);
  });

  it('handles malformed JSON, missing fields, wrong types, invalid enums, and empty LLM output', async () => {
    const invalidPayloads = [
      'not valid json at all',
      '',
      JSON.stringify({ projectTitle: 'Missing required fields' }),
      JSON.stringify(makeContext({ targetUsers: 'should-be-array' as never })),
      JSON.stringify(
        makeContext({
          primaryObjective: {
            description: 'Objective',
            problemAddressed: null,
            intendedOutcome: null,
            basis: 'guaranteed' as never,
            evidence: null,
          },
        }),
      ),
    ];

    for (const raw of invalidPayloads) {
      const app = createApp({ llmProvider: makeMockProvider(raw) });
      const res = await app.request('/api/project-understanding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectRequest:
            'Build a platform where farmers upload crop photos for disease detection.',
          analysisMode: 'essential',
        }),
      });
      expect(res.status).toBe(502);
      expect(apiErrorResponseSchema.safeParse(await res.json()).success).toBe(true);
    }
  });
});

describe('POST /api/project-understanding — dynamic contexts & grounding guard', () => {
  const cases: Array<{ name: string; request: string; context: ProjectContext }> = [
    {
      name: 'Portfolio website',
      request: 'I am an independent architect and need a portfolio website with a project gallery.',
      context: makeContext({
        projectTitle: 'Architect Portfolio Website',
        projectType: 'Portfolio website',
        domain: 'Architecture',
        targetUsers: [{ name: 'Prospective clients', basis: 'inferred', evidence: null }],
        coreConcepts: [{ name: 'Project gallery', basis: 'explicit', evidence: 'project gallery' }],
      }),
    },
    {
      name: 'Agricultural AI platform',
      request:
        'Build a platform where farmers can upload crop images and identify plant diseases using AI.',
      context: makeContext({
        projectTitle: 'AI Crop Disease Detection Platform',
        projectType: 'AI-powered application',
        domain: 'Agriculture',
        subdomain: 'Crop health',
        targetUsers: [{ name: 'Farmers', basis: 'explicit', evidence: 'farmers' }],
        coreConcepts: [{ name: 'Crop images', basis: 'explicit', evidence: 'crop images' }],
      }),
    },
    {
      name: 'Logistics platform',
      request:
        'Create a logistics coordination tool connecting businesses with transport providers.',
      context: makeContext({
        projectTitle: 'Freight Coordination Platform',
        projectType: 'Logistics platform',
        domain: 'Supply Chain & Logistics',
        targetUsers: [
          { name: 'Businesses', basis: 'explicit', evidence: 'businesses' },
          { name: 'Transport providers', basis: 'explicit', evidence: 'transport providers' },
        ],
      }),
    },
    {
      name: 'E-commerce platform',
      request: 'Build an e-commerce website with product listings and modern design.',
      context: makeContext({
        projectTitle: 'E-Commerce Storefront',
        projectType: 'E-commerce platform',
        domain: 'Retail',
        coreConcepts: [
          { name: 'Product listings', basis: 'explicit', evidence: 'product listings' },
        ],
      }),
    },
    {
      name: 'Unfamiliar project type',
      request: 'Make a community seed-exchange ledger for urban rooftop mushroom growers.',
      context: makeContext({
        projectTitle: 'Urban Mushroom Spore & Seed Exchange Ledger',
        projectType: 'Community exchange platform',
        domain: 'Urban Mycology & Community Sharing',
      }),
    },
    {
      name: 'Extremely vague request',
      request: 'We need a cool modern app for our business sometime soon.',
      context: makeContext({
        projectTitle: 'Unspecified Business Application',
        projectType: 'Application (unspecified)',
        domain: 'Unknown',
        unknowns: [
          { topic: 'Core purpose', description: 'Primary problem and features are not stated.' },
        ],
      }),
    },
  ];

  it.each(cases)('returns validated context for $name', async ({ request, context }) => {
    const app = createApp({ llmProvider: makeMockProvider(JSON.stringify(context)) });
    const res = await app.request('/api/project-understanding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectRequest: request, analysisMode: 'essential' }),
    });

    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    const parsed = projectUnderstandingResponseSchema.safeParse(body);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.data.projectContext.projectTitle).toBe(context.projectTitle);
      expect(parsed.data.data.meta.unverifiedEvidenceDowngrades).toBe(0);
    }
  });

  it('uses updated 4096/6144 output token budgets for essential and deep modes', async () => {
    const spy = vi.fn().mockResolvedValue({
      rawText: JSON.stringify(makeContext({ projectTitle: 'Budget Test' })),
      provider: 'mock-gemini',
      model: 'gemini-helium',
    });
    const app = createApp({
      llmProvider: { name: 'mock-gemini', model: 'gemini-helium', generateStructuredJson: spy },
    });

    await app.request('/api/project-understanding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectRequest: 'Build a simple team scheduling calendar app.',
        analysisMode: 'essential',
      }),
    });
    expect(spy.mock.calls[0]?.[0].maxOutputTokens).toBe(4096);

    await app.request('/api/project-understanding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectRequest: 'Build a simple team scheduling calendar app.',
        analysisMode: 'deep',
      }),
    });
    expect(spy.mock.calls[1]?.[0].maxOutputTokens).toBe(6144);
  });

  it('accepts valid responses omitting optional fields (description)', async () => {
    const context = makeContext({
      projectTitle: 'Minimal Optional Fields',
      targetUsers: [{ name: 'Designers', basis: 'explicit', evidence: 'designers' }],
    });
    const app = createApp({ llmProvider: makeMockProvider(JSON.stringify(context)) });

    const res = await app.request('/api/project-understanding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectRequest: 'Build a typography reference board for designers.',
        analysisMode: 'essential',
      }),
    });

    expect(res.status).toBe(200);
  });

  it('logs only Zod issue paths and codes without raw values or client prompt on schema mismatch', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const badContext = makeContext({
      projectTitle: 'SECRET_BAD_VALUE_SHOULD_NOT_LOG',
      primaryObjective: {
        description: 'Objective',
        problemAddressed: null,
        intendedOutcome: null,
        basis: 'DEFINITELY_INVALID_ENUM' as never,
        evidence: null,
      },
    });
    const app = createApp({ llmProvider: makeMockProvider(JSON.stringify(badContext)) });

    const res = await app.request('/api/project-understanding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectRequest: 'CONFIDENTIAL_CLIENT_PROMPT_TEXT_12345',
        analysisMode: 'essential',
      }),
    });

    expect(res.status).toBe(502);
    const body = apiErrorResponseSchema.parse(await res.json());
    expect(body.error.code).toBe('LLM_SCHEMA_VALIDATION_ERROR');
    expect(body.error.message).toBe('The AI response did not match the expected data structure.');

    const combinedLogs = warnSpy.mock.calls.map((args) => String(args[0])).join('\n');
    expect(combinedLogs).toContain('"path":"primaryObjective.basis"');
    expect(combinedLogs).not.toContain('DEFINITELY_INVALID_ENUM');
    expect(combinedLogs).not.toContain('SECRET_BAD_VALUE_SHOULD_NOT_LOG');
    expect(combinedLogs).not.toContain('CONFIDENTIAL_CLIENT_PROMPT_TEXT_12345');
    warnSpy.mockRestore();
  });

  it('downgrades explicit items with fabricated quotes to inferred with null evidence', async () => {
    const context = makeContext({
      projectTitle: 'Grounding Guard Test',
      targetUsers: [
        {
          name: 'Enterprise admins',
          basis: 'explicit',
          evidence: 'enterprise administrators with SSO',
        },
      ],
    });

    const app = createApp({ llmProvider: makeMockProvider(JSON.stringify(context)) });
    const res = await app.request('/api/project-understanding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectRequest: 'Build a simple bookmark organizer for solo freelancers.',
        analysisMode: 'deep',
      }),
    });

    expect(res.status).toBe(200);
    const parsed = projectUnderstandingResponseSchema.parse(await res.json());
    expect(parsed.data.projectContext.targetUsers[0]).toEqual({
      name: 'Enterprise admins',
      basis: 'inferred',
      evidence: null,
    });
    expect(parsed.data.meta.unverifiedEvidenceDowngrades).toBe(1);
  });
});
