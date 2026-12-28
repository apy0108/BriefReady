import { apiErrorResponseSchema, refineRequirementsResponseSchema } from '@briefready/schemas';
import type {
  DiscoveredRequirement,
  ProjectContext,
  RequirementDiscoveryData,
} from '@briefready/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/index.js';
import { type LLMProvider, LLMProviderError } from '../src/providers/llm/llm-provider.interface.js';
import { EvidenceVerificationService } from '../src/services/evidence-verification/evidence-verification.service.js';

const PORTFOLIO_REQUEST =
  'I need a personal portfolio website to showcase my projects, skills and contact information. I want a clean and modern design that works on mobile and desktop.';

function makeContext(): ProjectContext {
  return {
    projectTitle: 'Personal Portfolio Website',
    projectType: 'Portfolio website',
    domain: 'Personal branding',
    subdomain: null,
    primaryObjective: {
      description: 'Showcase projects, skills, and contact info.',
      problemAddressed: null,
      intendedOutcome: null,
      basis: 'explicit',
      evidence: 'showcase my projects',
    },
    targetUsers: [],
    secondaryUsers: [],
    stakeholders: [],
    primaryWorkflows: [],
    coreConcepts: [],
    projectCharacteristics: [],
    contextualConsiderations: [],
    unknowns: [],
  };
}

function makeReq(overrides: Partial<DiscoveredRequirement> = {}): DiscoveredRequirement {
  return {
    id: 'REQ-001',
    title: 'Sample',
    description: 'Sample description.',
    category: 'General',
    requirementType: 'functional',
    status: 'confirmed',
    basis: 'explicit',
    evidence: { quote: 'showcase my projects', source: 'original_request' },
    reasoning: 'Stated in request.',
    importance: 'high',
    decisionNeeded: false,
    dependencies: [],
    suggestedApproach: null,
    ...overrides,
  };
}

function makeDiscovery(reqs: DiscoveredRequirement[]): RequirementDiscoveryData {
  return {
    discoveredRequirements: reqs,
    discoverySummary: {
      totalRequirements: reqs.length,
      confirmed: reqs.filter((r) => r.status === 'confirmed').length,
      unclear: reqs.filter((r) => r.status === 'unclear').length,
      inferred: reqs.filter((r) => r.status === 'inferred').length,
      missing: reqs.filter((r) => r.status === 'missing').length,
    },
    importantDecisions: [],
    dependencyInsights: [],
    discoveryWarnings: [],
    meta: {
      analysisMode: 'deep',
      provider: 'gemini',
      model: 'gemini-helium',
      promptVersion: '2.0.0',
      unverifiedEvidenceDowngrades: 0,
      duplicatesRemoved: 0,
      invalidDependenciesRemoved: 0,
      circularDependenciesRemoved: 0,
    },
  };
}

function makeQuality(score: 0 | 1 | 2 | 3 | 4 | 5 = 3) {
  const dim = { score, explanation: score === 0 ? 'Insufficient detail.' : 'Assessed.' };
  return {
    clarity: dim,
    completeness: dim,
    consistency: dim,
    testability: dim,
    feasibility: dim,
    traceability: dim,
    atomicity: dim,
    unambiguity: dim,
  };
}

function makeProvider(rawText: string): LLMProvider {
  return {
    name: 'mock-gemini',
    model: 'gemini-helium',
    generateStructuredJson: vi.fn().mockResolvedValue({
      rawText,
      provider: 'mock-gemini',
      model: 'gemini-helium',
    }),
  };
}

describe('POST /api/v1/analyses/refine-requirements (Phase 6)', () => {
  const verificationService = new EvidenceVerificationService();

  it('preserves Phase 5 evidence/verification, detects deterministic & AI duplicates, enforces proposed criteria on unverified items, and drops invalid IDs', async () => {
    const reqs = [
      makeReq({
        id: 'REQ-001',
        title: 'Display contact details',
        description: 'Show email and phone information on the contact page.',
        status: 'confirmed',
        evidence: { quote: 'contact information', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-002',
        title: 'Display contact details', // exact deterministic duplicate
        description: 'Display owner contact information.',
        status: 'confirmed',
        evidence: { quote: 'contact information', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-003',
        title: 'Clean and modern design',
        description: 'The website should have a clean and modern design.',
        requirementType: 'non_functional',
        status: 'unclear',
        evidence: { quote: 'clean and modern design', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-004',
        title: 'Hosting environment',
        description: 'Decide where to host the portfolio.',
        requirementType: 'technical',
        status: 'missing',
        basis: 'inferred',
        evidence: null,
      }),
    ];
    const discoveryData = makeDiscovery(reqs);
    const verificationReport = verificationService.verify({
      originalRequest: PORTFOLIO_REQUEST,
      projectContext: makeContext(),
      discoveryData,
    });

    const rawOutput = {
      refinedRequirements: [
        {
          id: 'REF-1',
          originalRequirementId: 'REQ-001',
          refinedTitle: 'Display Contact Information',
          refinedDescription: 'Show the owner contact details in a dedicated contact section.',
          requirementCategory: 'Contact',
          requirementType: 'functional',
          additionalDimensions: ['data'],
          refinementStatus: 'refined',
          qualityAssessment: makeQuality(4),
          qualityIssues: [],
          atomicityStatus: 'atomic',
          parentRequirementId: null,
          clarificationNeeded: false,
          clarificationQuestion: null,
          clarificationWhyItMatters: null,
          implementationImpact: null,
          proposedAcceptanceCriteria: [
            {
              statement: 'Visitors can view the contact information section.',
              status: 'established',
              basisNote: 'Directly supported by client request.',
            },
          ],
          refinementRationale: 'Made wording concise and testable.',
        },
        {
          id: 'REF-2',
          originalRequirementId: 'REQ-003',
          refinedTitle: 'Clean and Modern Visual Layout',
          refinedDescription:
            'Use a visually consistent layout and contemporary design style agreed with the client.',
          requirementCategory: 'Visual Design',
          requirementType: 'non_functional',
          additionalDimensions: [],
          refinementStatus: 'needs_clarification',
          qualityAssessment: { ...makeQuality(2), testability: { score: 0, explanation: 'No style guide.' } },
          qualityIssues: [{ code: 'VAGUE_WORDING', message: '"clean and modern" is subjective.' }],
          atomicityStatus: 'compound',
          parentRequirementId: null,
          clarificationNeeded: true,
          clarificationQuestion: 'Can you share 2–3 reference websites?',
          clarificationWhyItMatters: 'Prevents subjective redesign rounds.',
          implementationImpact: 'Affects styling and design review.',
          proposedAcceptanceCriteria: [
            {
              statement: 'Matches approved visual references.',
              // Attempted "established" on an UNCLEAR item -> MUST downgrade to "proposed"!
              status: 'established',
              basisNote: 'Needs client sign-off.',
            },
          ],
          refinementRationale: 'Removed subjective phrasing without inventing design rules.',
        },
        {
          id: 'REF-3',
          originalRequirementId: 'REQ-004',
          refinedTitle: 'Hosting Environment Decision',
          refinedDescription: 'Select an agreed hosting provider prior to deployment.',
          requirementCategory: 'Infrastructure',
          requirementType: 'technical',
          additionalDimensions: ['operational'],
          refinementStatus: 'needs_clarification',
          qualityAssessment: makeQuality(0),
          qualityIssues: [{ code: 'INCOMPLETE', message: 'Hosting provider is unspecified.' }],
          atomicityStatus: 'not_assessable',
          parentRequirementId: null,
          clarificationNeeded: true,
          clarificationQuestion: 'Do you already have a hosting provider?',
          clarificationWhyItMatters: 'Determines deployment workflow.',
          implementationImpact: 'Affects build config and DNS.',
          proposedAcceptanceCriteria: [],
          refinementRationale: 'Kept open without inventing a vendor.',
        },
        {
          // Unknown originalRequirementId -> MUST be dropped!
          id: 'REF-GHOST',
          originalRequirementId: 'REQ-999',
          refinedTitle: 'Ghost',
          refinedDescription: 'Should be dropped.',
          requirementCategory: 'Invalid',
          requirementType: 'functional',
          additionalDimensions: [],
          refinementStatus: 'refined',
          qualityAssessment: makeQuality(1),
          qualityIssues: [],
          atomicityStatus: 'atomic',
          parentRequirementId: null,
          clarificationNeeded: false,
          clarificationQuestion: null,
          clarificationWhyItMatters: null,
          implementationImpact: null,
          proposedAcceptanceCriteria: [],
          refinementRationale: 'Invalid.',
        },
      ],
      duplicateCandidates: [
        {
          requirementIdA: 'REQ-001',
          requirementIdB: 'REQ-999', // invalid pair -> dropped
          overlapExplanation: 'Invalid',
          scopeComparison: 'Invalid',
          suggestedAction: 'manual_review',
        },
      ],
      conflicts: [
        {
          relatedRequirementIds: ['REQ-001', 'REQ-003'],
          description: 'Sample tension',
          supportingEvidence: ['contact information'],
          potentialInterpretations: ['Minimalist vs. rich contact card'],
          clarificationQuestion: 'Which contact fields should appear?',
        },
      ],
    };

    const app = createApp({ llmProvider: makeProvider(JSON.stringify(rawOutput)) });
    const res = await app.request('/api/v1/analyses/refine-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: PORTFOLIO_REQUEST,
        projectContext: makeContext(),
        discoveryData,
        verificationReport,
        analysisMode: 'deep',
        runId: 'run-p6',
      }),
    });

    expect(res.status).toBe(200);
    const parsed = refineRequirementsResponseSchema.parse(await res.json());
    const report = parsed.data;

    expect(report.meta.invalidIdsRemoved).toBe(2);
    expect(report.meta.deterministicDuplicatesAdded).toBe(1);
    expect(report.refinedRequirements).toHaveLength(3);
    expect(report.duplicateCandidates).toHaveLength(1);
    expect(report.duplicateCandidates[0]?.detectionMethod).toBe('deterministic_exact');

    // Phase 5 evidence IDs & statuses preserved
    const ref1 = report.refinedRequirements.find((r) => r.originalRequirementId === 'REQ-001');
    expect(ref1?.evidenceStatus).toBe('VERIFIED');
    expect(ref1?.evidenceIds.length).toBeGreaterThanOrEqual(1);
    expect(ref1?.proposedAcceptanceCriteria[0]?.status).toBe('established');

    // Unclear requirement acceptance criteria downgraded to "proposed"
    const ref3 = report.refinedRequirements.find((r) => r.originalRequirementId === 'REQ-003');
    expect(ref3?.originalClassification).toBe('unclear');
    expect(ref3?.proposedAcceptanceCriteria[0]?.status).toBe('proposed');
    expect(ref3?.proposedAcceptanceCriteria[0]?.requiresClientApproval).toBe(true);

    // 0 = Not assessable excluded from quality averages (clarity avg of [4, 2] = 3.0)
    expect(report.summary.qualityAverages.clarity).toBe(3);
    expect(report.summary.qualityAverages.testability).toBe(4);
    expect(report.summary.compoundRequirements).toBe(1);
    expect(report.summary.requiringClarification).toBe(2);
    expect(report.summary.conflictsDetected).toBe(1);
  });

  it('handles 429, 503, 504, invalid JSON, MAX_TOKENS, and Zod failures cleanly', async () => {
    const discoveryData = makeDiscovery([makeReq()]);
    const verificationReport = verificationService.verify({
      originalRequest: PORTFOLIO_REQUEST,
      projectContext: makeContext(),
      discoveryData,
    });
    const body = JSON.stringify({
      originalRequest: PORTFOLIO_REQUEST,
      projectContext: makeContext(),
      discoveryData,
      verificationReport,
      analysisMode: 'essential',
    });

    const cases: Array<[LLMProvider, number, string]> = [
      [
        {
          name: 'mock',
          model: 'gemini-helium',
          generateStructuredJson: vi.fn().mockRejectedValue(
            new LLMProviderError({
              code: 'LLM_RATE_LIMITED',
              message: 'API request limit reached.',
              statusCode: 429,
              retryable: true,
            }),
          ),
        },
        429,
        'LLM_RATE_LIMITED',
      ],
      [
        {
          name: 'mock',
          model: 'gemini-helium',
          generateStructuredJson: vi.fn().mockRejectedValue(
            new LLMProviderError({
              code: 'LLM_UNAVAILABLE',
              message: 'Gemini busy.',
              statusCode: 503,
              retryable: true,
            }),
          ),
        },
        503,
        'LLM_UNAVAILABLE',
      ],
      [
        {
          name: 'mock',
          model: 'gemini-helium',
          generateStructuredJson: vi.fn().mockRejectedValue(
            new LLMProviderError({
              code: 'LLM_TIMEOUT',
              message: 'Timed out.',
              statusCode: 504,
              retryable: true,
            }),
          ),
        },
        504,
        'LLM_TIMEOUT',
      ],
      [
        {
          name: 'mock',
          model: 'gemini-helium',
          generateStructuredJson: vi.fn().mockRejectedValue(
            new LLMProviderError({
              code: 'LLM_INCOMPLETE_RESPONSE',
              message: 'Truncated.',
              statusCode: 502,
              retryable: false,
            }),
          ),
        },
        502,
        'LLM_INCOMPLETE_RESPONSE',
      ],
      [makeProvider('not-json'), 502, 'LLM_INVALID_JSON'],
      [makeProvider('{"refinedRequirements":"wrong"}'), 502, 'LLM_SCHEMA_VALIDATION_ERROR'],
    ];

    for (const [provider, status, code] of cases) {
      const app = createApp({ llmProvider: provider });
      const res = await app.request('/api/v1/analyses/refine-requirements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      expect(res.status).toBe(status);
      expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(code);
    }
  });

  it('Tests 1, 4, 7, 10: downgrades unsupported "GitHub link" criterion to proposed, keeps parent-child atomicity, and never promotes unmentioned features', async () => {
    const request =
      'I need a personal portfolio website to showcase my projects, skills and contact information. I want a clean and modern design that works on mobile and desktop. Visitors should be able to view my work and contact me. I also want to update my projects in the future.';

    const reqs = [
      makeReq({
        id: 'REQ-001',
        title: 'Projects showcase',
        description: 'Showcase projects on the portfolio website.',
        status: 'confirmed',
        basis: 'explicit',
        evidence: { quote: 'showcase my projects', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-002',
        title: 'Visitor actions',
        description: 'Visitors should be able to view my work and contact me.',
        status: 'confirmed',
        basis: 'explicit',
        evidence: { quote: 'view my work and contact me', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-003',
        title: 'Contact submission flow',
        description: 'Provide a way for visitors to contact the owner.',
        status: 'inferred',
        basis: 'inferred',
        evidence: null,
        parentRequirementId: 'REQ-002',
      }),
      makeReq({
        id: 'REQ-004',
        title: 'User authentication',
        description: 'Optional login if restricted access is desired.',
        status: 'missing',
        basis: 'inferred',
        evidence: null,
      }),
      makeReq({
        id: 'REQ-005',
        title: 'Analytics integration',
        description: 'Optional visitor analytics.',
        status: 'missing',
        basis: 'inferred',
        evidence: null,
      }),
    ];

    const discoveryData = makeDiscovery(reqs);
    const verificationReport = verificationService.verify({
      originalRequest: request,
      projectContext: makeContext(),
      discoveryData,
    });

    const raw = {
      refinedRequirements: [
        {
          id: 'REF-001',
          originalRequirementId: 'REQ-001',
          refinedTitle: 'Projects Showcase',
          refinedDescription: 'Display projects in a dedicated portfolio section.',
          requirementCategory: 'Portfolio Content',
          requirementType: 'functional',
          additionalDimensions: ['data'],
          refinementStatus: 'refined',
          qualityAssessment: makeQuality(4),
          qualityIssues: [],
          atomicityStatus: 'atomic',
          parentRequirementId: null,
          clarificationNeeded: false,
          clarificationQuestion: null,
          clarificationWhyItMatters: null,
          implementationImpact: null,
          proposedAcceptanceCriteria: [
            {
              statement: 'The portfolio contains a section for displaying projects.',
              status: 'established',
              basisNote: 'Directly stated.',
            },
            {
              // MUST be deterministically downgraded to proposed because "GitHub" is not in request!
              statement: 'Every project must include a GitHub link.',
              status: 'established',
              basisNote: 'Common portfolio pattern.',
            },
          ],
          refinementRationale: 'Clarified showcase section.',
        },
        {
          id: 'REF-002',
          originalRequirementId: 'REQ-002',
          refinedTitle: 'Visitor Work Viewing and Contact',
          refinedDescription: 'Enable visitors to view portfolio work and reach the owner.',
          requirementCategory: 'Core Workflows',
          requirementType: 'functional',
          additionalDimensions: ['user_stakeholder'],
          refinementStatus: 'proposed_decomposition',
          qualityAssessment: makeQuality(3),
          qualityIssues: [{ code: 'COMPOUND', message: 'Combines two independent behaviors.' }],
          atomicityStatus: 'compound',
          parentRequirementId: null,
          clarificationNeeded: true,
          clarificationQuestion: 'Should contact use displayed details or a submission form?',
          clarificationWhyItMatters: 'Determines backend need.',
          implementationImpact: 'Static info vs. form endpoint.',
          proposedAcceptanceCriteria: [],
          refinementRationale: 'Flagged compound statement for decomposition.',
        },
        {
          id: 'REF-003',
          originalRequirementId: 'REQ-003',
          refinedTitle: 'Visitor Contact Mechanism',
          refinedDescription: 'Provide an agreed contact mechanism for visitors.',
          requirementCategory: 'Contact',
          requirementType: 'functional',
          additionalDimensions: [],
          refinementStatus: 'needs_clarification',
          qualityAssessment: makeQuality(2),
          qualityIssues: [],
          atomicityStatus: 'decomposed_child',
          parentRequirementId: 'REQ-002',
          clarificationNeeded: true,
          clarificationQuestion: 'Email link or contact form?',
          clarificationWhyItMatters: 'Affects scope.',
          implementationImpact: 'Frontend link vs. mail API.',
          proposedAcceptanceCriteria: [],
          refinementRationale: 'Decomposed child kept inferred.',
        },
        {
          id: 'REF-004',
          originalRequirementId: 'REQ-004',
          refinedTitle: 'Optional User Authentication',
          refinedDescription: 'Confirm whether login is needed.',
          requirementCategory: 'Security',
          requirementType: 'security_privacy',
          additionalDimensions: [],
          refinementStatus: 'needs_clarification',
          qualityAssessment: makeQuality(0),
          qualityIssues: [],
          atomicityStatus: 'not_assessable',
          parentRequirementId: null,
          clarificationNeeded: true,
          clarificationQuestion: 'Is user login required?',
          clarificationWhyItMatters: 'Major scope impact.',
          implementationImpact: 'Adds auth system.',
          proposedAcceptanceCriteria: [],
          refinementRationale: 'Not requested by client.',
        },
        {
          id: 'REF-005',
          originalRequirementId: 'REQ-005',
          refinedTitle: 'Optional Analytics',
          refinedDescription: 'Confirm whether analytics tracking is needed.',
          requirementCategory: 'Operations',
          requirementType: 'operational',
          additionalDimensions: [],
          refinementStatus: 'needs_clarification',
          qualityAssessment: makeQuality(0),
          qualityIssues: [],
          atomicityStatus: 'not_assessable',
          parentRequirementId: null,
          clarificationNeeded: true,
          clarificationQuestion: 'Should analytics be included?',
          clarificationWhyItMatters: 'Privacy notice impact.',
          implementationImpact: 'Adds script/service.',
          proposedAcceptanceCriteria: [],
          refinementRationale: 'Not requested by client.',
        },
      ],
      duplicateCandidates: [],
      conflicts: [],
    };

    const app = createApp({ llmProvider: makeProvider(JSON.stringify(raw)) });
    const res = await app.request('/api/v1/analyses/refine-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: request,
        projectContext: makeContext(),
        discoveryData,
        verificationReport,
        analysisMode: 'deep',
      }),
    });

    expect(res.status).toBe(200);
    const report = refineRequirementsResponseSchema.parse(await res.json()).data;

    const r1 = report.refinedRequirements.find((r) => r.originalRequirementId === 'REQ-001')!;
    expect(r1.proposedAcceptanceCriteria[0]?.status).toBe('established');
    expect(r1.proposedAcceptanceCriteria[1]?.status).toBe('proposed');
    expect(r1.proposedAcceptanceCriteria[1]?.requiresClientApproval).toBe(true);
    expect(r1.proposedAcceptanceCriteria[1]?.basisNote).toContain('GitHub');

    const r3 = report.refinedRequirements.find((r) => r.originalRequirementId === 'REQ-003')!;
    expect(r3.parentRequirementId).toBe('REQ-002');
    expect(r3.originalClassification).toBe('inferred');

    const r4 = report.refinedRequirements.find((r) => r.originalRequirementId === 'REQ-004')!;
    const r5 = report.refinedRequirements.find((r) => r.originalRequirementId === 'REQ-005')!;
    expect(r4.originalClassification).toBe('missing');
    expect(r5.originalClassification).toBe('missing');
    expect(report.summary.compoundRequirements).toBe(1);
  });

  it('requests measured 12288 (essential) and 16384 (deep) maxOutputTokens budgets', async () => {
    const discoveryData = makeDiscovery([makeReq()]);
    const verificationReport = verificationService.verify({
      originalRequest: PORTFOLIO_REQUEST,
      projectContext: makeContext(),
      discoveryData,
    });
    const spy = vi.fn().mockResolvedValue({
      rawText: JSON.stringify({
        refinedRequirements: [],
        duplicateCandidates: [],
        conflicts: [],
      }),
      provider: 'mock-gemini',
      model: 'gemini-helium',
    });

    const app = createApp({
      llmProvider: { name: 'mock-gemini', model: 'gemini-helium', generateStructuredJson: spy },
    });

    await app.request('/api/v1/analyses/refine-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: PORTFOLIO_REQUEST,
        projectContext: makeContext(),
        discoveryData,
        verificationReport,
        analysisMode: 'essential',
      }),
    });
    expect(spy.mock.calls[0]?.[0].maxOutputTokens).toBe(12_288);

    await app.request('/api/v1/analyses/refine-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: PORTFOLIO_REQUEST,
        projectContext: makeContext(),
        discoveryData,
        verificationReport,
        analysisMode: 'deep',
      }),
    });
    expect(spy.mock.calls[1]?.[0].maxOutputTokens).toBe(16_384);
  });

  it('assigns deterministic REF-<originalRequirementId> IDs even when raw LLM IDs change across runs', async () => {
    const reqs = [
      makeReq({ id: 'REQ-001', title: 'Product browsing', description: 'Browse catalog products.' }),
      makeReq({ id: 'REQ-002', title: 'Shopping cart', description: 'Add products to cart.' }),
    ];
    const discoveryData = makeDiscovery(reqs);
    const verificationReport = verificationService.verify({
      originalRequest: PORTFOLIO_REQUEST,
      projectContext: makeContext(),
      discoveryData,
    });

    const makeRunPayload = (idA: string, idB: string) =>
      JSON.stringify({
        refinedRequirements: [
          {
            id: idA,
            originalRequirementId: 'REQ-001',
            refinedTitle: 'Product Browsing',
            refinedDescription: 'Allow visitors to browse products.',
            requirementCategory: 'Catalog',
            requirementType: 'functional',
            additionalDimensions: [],
            refinementStatus: 'refined',
            qualityAssessment: makeQuality(4),
            qualityIssues: [],
            atomicityStatus: 'atomic',
            parentRequirementId: null,
            clarificationNeeded: false,
            clarificationQuestion: null,
            clarificationWhyItMatters: null,
            implementationImpact: null,
            proposedAcceptanceCriteria: [],
            refinementRationale: 'Clarified browsing.',
          },
          {
            id: idB,
            originalRequirementId: 'REQ-002',
            refinedTitle: 'Shopping Cart',
            refinedDescription: 'Allow visitors to collect items in a cart.',
            requirementCategory: 'Checkout',
            requirementType: 'functional',
            additionalDimensions: [],
            refinementStatus: 'refined',
            qualityAssessment: makeQuality(3),
            qualityIssues: [],
            atomicityStatus: 'atomic',
            parentRequirementId: null,
            clarificationNeeded: true,
            clarificationQuestion: 'Persist carts across sessions?',
            clarificationWhyItMatters: 'Impacts storage.',
            implementationImpact: 'Session vs. database.',
            proposedAcceptanceCriteria: [],
            refinementRationale: 'Clarified cart behavior.',
          },
        ],
        duplicateCandidates: [],
        conflicts: [],
      });

    const app1 = createApp({ llmProvider: makeProvider(makeRunPayload('LLM-X', 'LLM-Y')) });
    const res1 = await app1.request('/api/v1/analyses/refine-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: PORTFOLIO_REQUEST,
        projectContext: makeContext(),
        discoveryData,
        verificationReport,
        analysisMode: 'essential',
      }),
    });
    const run1 = refineRequirementsResponseSchema.parse(await res1.json()).data;

    const app2 = createApp({ llmProvider: makeProvider(makeRunPayload('OTHER-1', 'OTHER-2')) });
    const res2 = await app2.request('/api/v1/analyses/refine-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: PORTFOLIO_REQUEST,
        projectContext: makeContext(),
        discoveryData,
        verificationReport,
        analysisMode: 'essential',
      }),
    });
    const run2 = refineRequirementsResponseSchema.parse(await res2.json()).data;

    expect(run1.refinedRequirements.map((r) => r.id)).toEqual(['REF-REQ-001', 'REF-REQ-002']);
    expect(run2.refinedRequirements.map((r) => r.id)).toEqual(['REF-REQ-001', 'REF-REQ-002']);
  });
});
