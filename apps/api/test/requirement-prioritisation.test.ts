import {
  apiErrorResponseSchema,
  prioritiseRequirementsResponseSchema,
} from '@briefready/schemas';
import type {
  DiscoveredRequirement,
  ProjectContext,
  RequirementDiscoveryData,
  RequirementRefinementReport,
} from '@briefready/shared-types';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/index.js';
import { type LLMProvider, LLMProviderError } from '../src/providers/llm/llm-provider.interface.js';
import { EvidenceVerificationService } from '../src/services/evidence-verification/evidence-verification.service.js';
import {
  calculateWeightedPriorityScore,
  normalizePrioritisationOutput,
} from '../src/services/requirement-prioritisation/requirement-prioritisation.normalizer.js';
import { mapScoreToPriority } from '../src/services/requirement-prioritisation/requirement-prioritisation.types.js';

const REQUEST =
  'Build an online store with product browsing, shopping cart, order placement, and payment integration.';

function makeContext(): ProjectContext {
  return {
    projectTitle: 'Online Store',
    projectType: 'E-commerce website',
    domain: 'Retail',
    subdomain: null,
    primaryObjective: {
      description: 'Sell products online.',
      problemAddressed: null,
      intendedOutcome: null,
      basis: 'explicit',
      evidence: 'online store',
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

function makeReq(id: string, title: string, status: DiscoveredRequirement['status'] = 'confirmed', quote: string | null = 'online store'): DiscoveredRequirement {
  return {
    id,
    title,
    description: `${title} description.`,
    category: 'Commerce',
    requirementType: 'functional',
    status,
    basis: status === 'confirmed' || status === 'unclear' ? 'explicit' : 'inferred',
    evidence: quote ? { quote, source: 'original_request' } : null,
    reasoning: 'Reasoning.',
    importance: 'high',
    decisionNeeded: status !== 'confirmed',
    dependencies: [],
    suggestedApproach: null,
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

function makeRefinement(reqs: DiscoveredRequirement[], sourceFp: string): RequirementRefinementReport {
  return {
    runId: 'run-p7',
    sourceFingerprint: sourceFp,
    verificationFingerprint: sourceFp,
    refinedRequirements: reqs.map((r) => ({
      id: `REF-${r.id}`,
      originalRequirementId: r.id,
      title: r.title,
      refinedTitle: r.title,
      originalDescription: r.description,
      refinedDescription: r.description,
      requirementCategory: r.category,
      requirementType: r.requirementType,
      additionalDimensions: [],
      originalClassification: r.status,
      refinementStatus: 'refined',
      evidenceStatus: r.status === 'confirmed' ? 'VERIFIED' : 'UNVERIFIED',
      qualityAssessment: {
        clarity: { score: 4, explanation: 'Clear.' },
        completeness: { score: 3, explanation: 'OK.' },
        consistency: { score: 4, explanation: 'OK.' },
        testability: { score: 4, explanation: 'OK.' },
        feasibility: { score: 4, explanation: 'OK.' },
        traceability: { score: 4, explanation: 'OK.' },
        atomicity: { score: 4, explanation: 'OK.' },
        unambiguity: { score: 4, explanation: 'OK.' },
      },
      qualityIssues: [],
      atomicityStatus: 'atomic',
      parentRequirementId: null,
      duplicateCandidates: [],
      dependencies: [],
      clarificationNeeded: r.decisionNeeded,
      clarificationQuestion: null,
      clarificationWhyItMatters: null,
      implementationImpact: null,
      proposedAcceptanceCriteria: [],
      evidenceIds: [],
      sourceIds: ['SRC-001'],
      refinementRationale: 'Clean.',
      requiresClientApproval: false,
    })),
    duplicateCandidates: [],
    conflicts: [],
    summary: {
      totalAssessed: reqs.length,
      needingRefinement: reqs.length,
      readyForReview: 0,
      potentialDuplicates: 0,
      compoundRequirements: 0,
      requiringClarification: 0,
      withAcceptanceCriteria: 0,
      conflictsDetected: 0,
      qualityAverages: {
        clarity: 4,
        completeness: 3,
        consistency: 4,
        testability: 4,
        feasibility: 4,
        traceability: 4,
      },
    },
    warnings: [],
    meta: {
      analysisMode: 'deep',
      provider: 'mock',
      model: 'gemini-helium',
      promptVersion: '1.0.0',
      refinedAt: '2026-12-28T06:00:00.000Z',
      invalidIdsRemoved: 0,
      deterministicDuplicatesAdded: 0,
    },
    isStale: false,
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

describe('Phase 7 — Priority calculation & graph validation (Tests 1–14)', () => {
  const verificationService = new EvidenceVerificationService();

  it('Test 1 & 2: calculates weighted scores accurately and never treats missing scores as zero', () => {
    const full = calculateWeightedPriorityScore({
      businessValue: { score: 5, explanation: 'Core.' },
      userImpact: { score: 5, explanation: 'All users.' },
      risk: { score: 4, explanation: 'High.' },
      urgency: { score: 5, explanation: 'Early.' },
    });
    // 5*0.35 + 5*0.30 + 4*0.20 + 5*0.15 = 1.75 + 1.5 + 0.8 + 0.75 = 4.80
    expect(full.score).toBe(4.8);
    expect(mapScoreToPriority(full.score)).toBe('critical');
    expect(mapScoreToPriority(4.0)).toBe('high');
    expect(mapScoreToPriority(3.2)).toBe('medium');
    expect(mapScoreToPriority(2.1)).toBe('low');
    expect(mapScoreToPriority(1.2)).toBe('deferred');

    // Missing dimensions re-normalize weights (never treated as 0!)
    const partial = calculateWeightedPriorityScore({
      businessValue: { score: 5, explanation: 'High value.' },
      userImpact: { score: null, explanation: 'Unknown.' },
      risk: { score: null, explanation: 'Unknown.' },
      urgency: { score: null, explanation: 'Unknown.' },
    });
    expect(partial.score).toBe(5);
    expect(partial.breakdown).toContain('UI: N/A');

    const allMissing = calculateWeightedPriorityScore({
      businessValue: { score: null, explanation: 'Unknown.' },
      userImpact: { score: null, explanation: 'Unknown.' },
      risk: { score: null, explanation: 'Unknown.' },
      urgency: { score: null, explanation: 'Unknown.' },
    });
    expect(allMissing.score).toBeNull();
    expect(mapScoreToPriority(null)).toBe('medium');
  });

  it('Tests 3–11: validates graph, flags cycles without deleting, rejects self/invalid IDs, keeps suggested unconfirmed, identifies blocked & independent nodes, and sequences validly', () => {
    const reqs = [
      makeReq('REQ-001', 'Product browsing', 'confirmed', 'product browsing'),
      makeReq('REQ-002', 'Shopping cart', 'confirmed', 'shopping cart'),
      makeReq('REQ-003', 'Payment gateway', 'missing', null),
      makeReq('REQ-004', 'Order placement', 'confirmed', 'order placement'),
      makeReq('REQ-005', 'Static FAQ', 'inferred', null),
      makeReq('REQ-006', 'Cycle Node A', 'inferred', null),
      makeReq('REQ-007', 'Cycle Node B', 'inferred', null),
    ];
    const discoveryData = makeDiscovery(reqs);
    const verificationReport = verificationService.verify({
      originalRequest: REQUEST,
      projectContext: makeContext(),
      discoveryData,
    });
    const sourceFp = computeSourceFingerprint(REQUEST);
    const refinementReport = makeRefinement(reqs, sourceFp);

    const normalized = normalizePrioritisationOutput(
      {
        assessments: [
          {
            requirementId: 'REQ-001',
            businessValue: { score: 5, explanation: 'Core.' },
            userImpact: { score: 5, explanation: 'Core.' },
            risk: { score: 3, explanation: 'Med.' },
            urgency: { score: 5, explanation: 'First.' },
            effort: 'medium',
            effortExplanation: 'Catalog UI.',
            priorityRationale: 'Foundation.',
            moscow: 'must_have',
            moscowRationale: 'Essential.',
            recommendedStage: 'Foundation',
            stageRationale: 'Enables cart.',
          },
          {
            requirementId: 'REQ-002',
            businessValue: { score: 5, explanation: 'Core.' },
            userImpact: { score: 5, explanation: 'Core.' },
            risk: { score: 3, explanation: 'Med.' },
            urgency: { score: 4, explanation: 'Early.' },
            effort: 'medium',
            effortExplanation: 'Cart state.',
            priorityRationale: 'High.',
            moscow: 'must_have',
            moscowRationale: 'Required.',
            recommendedStage: 'Core Functionality',
            stageRationale: 'After browsing.',
          },
          {
            requirementId: 'REQ-003',
            businessValue: { score: 5, explanation: 'Needed to sell.' },
            userImpact: { score: 5, explanation: 'Checkout.' },
            risk: { score: 5, explanation: 'High.' },
            urgency: { score: 4, explanation: 'Early.' },
            effort: 'large',
            effortExplanation: 'Gateway.',
            priorityRationale: 'Critical even though missing details.',
            moscow: 'should_have', // separate from Critical priority!
            moscowRationale: 'Clarification required first.',
            recommendedStage: 'Integrations',
            stageRationale: 'Needs provider decision.',
          },
        ],
        dependencies: [
          {
            sourceId: 'REQ-002',
            targetId: 'REQ-001',
            relationshipType: 'depends_on',
            explanation: 'Cart needs products.',
            evidenceBasis: 'Workflow.',
            confidence: 'high',
            origin: 'suggested',
          },
          {
            sourceId: 'REQ-004',
            targetId: 'REQ-003',
            relationshipType: 'depends_on',
            explanation: 'Order checkout waits on payment gateway decision.',
            evidenceBasis: 'Checkout flow.',
            confidence: 'high',
            origin: 'suggested',
          },
          // Self-dependency -> flagged & dropped
          {
            sourceId: 'REQ-001',
            targetId: 'REQ-001',
            relationshipType: 'depends_on',
            explanation: 'Self loop.',
            evidenceBasis: 'Invalid.',
            confidence: 'low',
            origin: 'suggested',
          },
          // Invalid ID -> flagged & dropped
          {
            sourceId: 'REQ-001',
            targetId: 'REQ-999',
            relationshipType: 'requires',
            explanation: 'Ghost target.',
            evidenceBasis: 'Invalid.',
            confidence: 'low',
            origin: 'suggested',
          },
          // Circular dependency REQ-006 <-> REQ-007 -> MUST be flagged, NOT silently deleted!
          {
            sourceId: 'REQ-006',
            targetId: 'REQ-007',
            relationshipType: 'depends_on',
            explanation: 'A needs B.',
            evidenceBasis: 'Inferred.',
            confidence: 'low',
            origin: 'suggested',
          },
          {
            sourceId: 'REQ-007',
            targetId: 'REQ-006',
            relationshipType: 'depends_on',
            explanation: 'B needs A.',
            evidenceBasis: 'Inferred.',
            confidence: 'low',
            origin: 'suggested',
          },
        ],
      },
      {
        originalRequest: REQUEST,
        projectContext: makeContext(),
        discoveryData,
        verificationReport,
        refinementReport,
        analysisMode: 'deep',
      },
    );

    const issueTypes = normalized.dependencyGraph.validationIssues.map((i) => i.issueType);
    expect(issueTypes).toContain('SELF_DEPENDENCY');
    expect(issueTypes).toContain('INVALID_REQUIREMENT_REFERENCE');
    expect(issueTypes).toContain('CIRCULAR_DEPENDENCY');

    // Cycles preserved visibly, never silently removed
    expect(normalized.dependencyGraph.cycles).toHaveLength(1);

    // Suggested relationships remain suggested and require human confirmation
    expect(normalized.dependencyGraph.edges.every((e) => e.requiresHumanConfirmation)).toBe(true);

    // Critical + missing evidence stays Critical in priority AND distinct from MoSCoW
    const req3 = normalized.assessments.find((a) => a.requirementId === 'REQ-003')!;
    expect(req3.priority).toBe('critical');
    expect(req3.moscow).toBe('should_have');
    expect(req3.evidenceConfidence).toBe('UNVERIFIED');
    expect(req3.clarificationRequired).toBe(true);

    // REQ-004 is blocked by missing REQ-003; REQ-005 is independent
    expect(normalized.blockedRequirements.some((b) => b.requirementId === 'REQ-004')).toBe(true);
    expect(normalized.independentRequirements.some((i) => i.requirementId === 'REQ-005')).toBe(
      true,
    );

    // Valid dependency order: REQ-001 precedes REQ-002; REQ-003 precedes REQ-004
    const order = normalized.implementationSequence.orderedRequirementIds;
    expect(order.indexOf('REQ-001')).toBeLessThan(order.indexOf('REQ-002'));
    expect(order.indexOf('REQ-003')).toBeLessThan(order.indexOf('REQ-004'));
  });
});

describe('POST /api/v1/analyses/prioritise-requirements (Test 15)', () => {
  const verificationService = new EvidenceVerificationService();

  it('returns 200 valid report and handles 400, 413, 429, 503, 504, invalid JSON, incomplete, and Zod errors', async () => {
    const reqs = [makeReq('REQ-001', 'Product browsing', 'confirmed', 'product browsing')];
    const discoveryData = makeDiscovery(reqs);
    const verificationReport = verificationService.verify({
      originalRequest: REQUEST,
      projectContext: makeContext(),
      discoveryData,
    });
    const refinementReport = makeRefinement(reqs, computeSourceFingerprint(REQUEST));
    const body = JSON.stringify({
      originalRequest: REQUEST,
      projectContext: makeContext(),
      discoveryData,
      verificationReport,
      refinementReport,
      analysisMode: 'essential',
    });

    const okApp = createApp({
      llmProvider: makeProvider(JSON.stringify({ assessments: [], dependencies: [] })),
    });
    const okRes = await okApp.request('/api/v1/analyses/prioritise-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    expect(okRes.status).toBe(200);
    expect(prioritiseRequirementsResponseSchema.safeParse(await okRes.json()).success).toBe(true);

    // 400 validation error
    const badRes = await okApp.request('/api/v1/analyses/prioritise-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    expect(badRes.status).toBe(400);

    // 413 oversized
    const bigRes = await okApp.request('/api/v1/analyses/prioritise-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': '900000' },
      body: '{}',
    });
    expect(bigRes.status).toBe(413);

    const errorCases: Array<[LLMProvider, number, string]> = [
      [
        {
          name: 'm',
          model: 'gemini-helium',
          generateStructuredJson: vi.fn().mockRejectedValue(
            new LLMProviderError({
              code: 'LLM_RATE_LIMITED',
              message: 'Limit.',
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
          name: 'm',
          model: 'gemini-helium',
          generateStructuredJson: vi.fn().mockRejectedValue(
            new LLMProviderError({
              code: 'LLM_UNAVAILABLE',
              message: 'Busy.',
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
          name: 'm',
          model: 'gemini-helium',
          generateStructuredJson: vi.fn().mockRejectedValue(
            new LLMProviderError({
              code: 'LLM_TIMEOUT',
              message: 'Timeout.',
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
          name: 'm',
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
      [makeProvider('{"assessments":"wrong"}'), 502, 'LLM_SCHEMA_VALIDATION_ERROR'],
    ];

    for (const [provider, status, code] of errorCases) {
      const app = createApp({ llmProvider: provider });
      const res = await app.request('/api/v1/analyses/prioritise-requirements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      expect(res.status).toBe(status);
      expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(code);
    }
  });
});
