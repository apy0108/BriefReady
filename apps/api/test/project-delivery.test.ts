import {
  apiErrorResponseSchema,
  generateProjectDeliveryResponseSchema,
} from '@briefready/schemas';
import type {
  DiscoveredRequirement,
  GenerateProjectDeliveryRequest,
  ProjectContext,
  RequirementDiscoveryData,
  RequirementPrioritisationReport,
  RequirementRefinementReport,
  StructuredProjectBrief,
} from '@briefready/shared-types';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/index.js';
import { type LLMProvider, LLMProviderError } from '../src/providers/llm/llm-provider.interface.js';
import { EvidenceVerificationService } from '../src/services/evidence-verification/evidence-verification.service.js';
import { normalizeProjectBriefOutput } from '../src/services/project-brief/project-brief.normalizer.js';
import { normalizeProjectDeliveryOutput } from '../src/services/project-delivery/project-delivery.normalizer.js';

const REQUEST =
  'Build an online store with product browsing, shopping cart, and checkout. Do not include a mobile app.';

function makeUpstreamRequest(): GenerateProjectDeliveryRequest {
  const projectContext: ProjectContext = {
    projectTitle: 'Online Store',
    projectType: 'E-commerce website',
    domain: 'Retail',
    subdomain: null,
    primaryObjective: {
      description: 'Sell products online.',
      problemAddressed: null,
      intendedOutcome: 'Customers purchase products online.',
      basis: 'explicit',
      evidence: 'online store',
    },
    targetUsers: [{ name: 'Shoppers', basis: 'explicit', evidence: 'online store' }],
    secondaryUsers: [],
    stakeholders: [{ name: 'Store owner', basis: 'inferred', evidence: null }],
    primaryWorkflows: [],
    coreConcepts: [],
    projectCharacteristics: [],
    contextualConsiderations: [],
    unknowns: [{ topic: 'Payment gateway', description: 'Provider not specified.' }],
  };

  const reqs: DiscoveredRequirement[] = [
    {
      id: 'REQ-001',
      title: 'Product browsing',
      description: 'Customers can browse products.',
      category: 'Catalog',
      requirementType: 'functional',
      status: 'confirmed',
      basis: 'explicit',
      evidence: { quote: 'product browsing', source: 'original_request' },
      reasoning: 'Stated.',
      importance: 'critical',
      decisionNeeded: false,
      dependencies: [],
      suggestedApproach: null,
    },
    {
      id: 'REQ-002',
      title: 'Shopping cart and checkout',
      description: 'Customers add items and check out.',
      category: 'Checkout',
      requirementType: 'functional',
      status: 'confirmed',
      basis: 'explicit',
      evidence: { quote: 'shopping cart', source: 'original_request' },
      reasoning: 'Stated.',
      importance: 'high',
      decisionNeeded: true,
      dependencies: ['REQ-001'],
      suggestedApproach: null,
    },
    {
      id: 'REQ-003',
      title: 'Payment provider integration',
      description: 'Online payment processor not yet chosen.',
      category: 'Integrations',
      requirementType: 'integration',
      status: 'missing',
      basis: 'inferred',
      evidence: null,
      reasoning: 'Required for checkout.',
      importance: 'critical',
      decisionNeeded: true,
      dependencies: [],
      suggestedApproach: null,
    },
  ];

  const discoveryData: RequirementDiscoveryData = {
    discoveredRequirements: reqs,
    discoverySummary: {
      totalRequirements: 3,
      confirmed: 2,
      unclear: 0,
      inferred: 0,
      missing: 1,
      ambiguities: 0,
      contradictions: 0,
      missingInformation: 1,
    },
    importantDecisions: ['Select payment gateway provider.'],
    missingInformation: [
      {
        id: 'MISS-001',
        topic: 'Payment gateway',
        whyItMatters: 'Blocks checkout.',
        implementationImpact: 'Cannot integrate payment flow.',
        clarificationQuestion: 'Which payment gateway should be integrated?',
        severity: 'high',
      },
    ],
    ambiguities: [],
    dependencyInsights: [],
    contradictions: [],
    risksAndConstraints: [],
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

  const verificationReport = new EvidenceVerificationService().verify({
    originalRequest: REQUEST,
    projectContext,
    discoveryData,
  });

  const sourceFingerprint = computeSourceFingerprint(REQUEST);
  const refinementReport: RequirementRefinementReport = {
    runId: 'run-p9',
    sourceFingerprint,
    verificationFingerprint: sourceFingerprint,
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
      dependencies: r.dependencies,
      clarificationNeeded: r.decisionNeeded,
      clarificationQuestion: null,
      clarificationWhyItMatters: null,
      implementationImpact: null,
      proposedAcceptanceCriteria:
        r.id === 'REQ-001'
          ? [
              {
                id: 'AC-001-01',
                statement: 'Customers can view listed products.',
                status: 'established',
                requiresClientApproval: false,
                basisNote: 'Supported by request.',
              },
            ]
          : [],
      evidenceIds: r.status === 'confirmed' ? ['EVD-001'] : [],
      sourceIds: ['SRC-001'],
      refinementRationale: 'Clean.',
      requiresClientApproval: r.decisionNeeded,
    })),
    duplicateCandidates: [],
    conflicts: [],
    summary: {
      totalAssessed: 3,
      needingRefinement: 1,
      readyForReview: 2,
      potentialDuplicates: 0,
      compoundRequirements: 0,
      requiringClarification: 2,
      withAcceptanceCriteria: 1,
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

  const prioritisationReport: RequirementPrioritisationReport = {
    runId: 'run-p9',
    sourceFingerprint,
    verificationFingerprint: sourceFingerprint,
    refinementFingerprint: sourceFingerprint,
    assessments: [
      {
        requirementId: 'REQ-001',
        title: 'Product browsing',
        businessValue: { score: 5, explanation: 'Core.' },
        userImpact: { score: 5, explanation: 'High.' },
        risk: { score: 2, explanation: 'Low.' },
        urgency: { score: 5, explanation: 'First.' },
        effort: 'medium',
        effortExplanation: 'Catalog.',
        priorityScore: 4.4,
        scoreBreakdown: 'Weighted.',
        priority: 'critical',
        priorityRationale: 'Core catalog.',
        moscow: 'must_have',
        moscowRationale: 'Essential.',
        evidenceConfidence: 'VERIFIED',
        clarificationRequired: false,
        recommendedStage: 'Foundation',
        stageRationale: 'First.',
        isBlocked: false,
        isIndependent: true,
      },
      {
        requirementId: 'REQ-002',
        title: 'Shopping cart and checkout',
        businessValue: { score: 5, explanation: 'Core.' },
        userImpact: { score: 5, explanation: 'High.' },
        risk: { score: 3, explanation: 'Med.' },
        urgency: { score: 4, explanation: 'Early.' },
        effort: 'medium',
        effortExplanation: 'Cart.',
        priorityScore: 4.45,
        scoreBreakdown: 'Weighted.',
        priority: 'high',
        priorityRationale: 'Needs catalog.',
        moscow: 'must_have',
        moscowRationale: 'Essential.',
        evidenceConfidence: 'VERIFIED',
        clarificationRequired: true,
        recommendedStage: 'Core',
        stageRationale: 'Second.',
        isBlocked: false,
        isIndependent: false,
      },
      {
        requirementId: 'REQ-003',
        title: 'Payment provider integration',
        businessValue: { score: 5, explanation: 'Sales.' },
        userImpact: { score: 5, explanation: 'All buyers.' },
        risk: { score: 5, explanation: 'High.' },
        urgency: { score: 5, explanation: 'Critical.' },
        effort: 'large',
        effortExplanation: 'Integration.',
        priorityScore: 5,
        scoreBreakdown: 'Weighted.',
        priority: 'critical',
        priorityRationale: 'Blocks checkout.',
        moscow: 'must_have',
        moscowRationale: 'Needed.',
        evidenceConfidence: 'UNVERIFIED',
        clarificationRequired: true,
        recommendedStage: 'Integrations',
        stageRationale: 'Needs decision.',
        isBlocked: true,
        isIndependent: false,
      },
    ],
    dependencyGraph: {
      nodes: [],
      edges: [
        {
          id: 'DEP-001',
          sourceId: 'REQ-002',
          targetId: 'REQ-001',
          relationshipType: 'depends_on',
          explanation: 'Cart needs catalog.',
          evidenceBasis: 'Flow.',
          confidence: 'high',
          origin: 'suggested',
          requiresHumanConfirmation: true,
        },
      ],
      cycles: [],
      validationIssues: [],
    },
    implementationSequence: {
      stages: [],
      orderedRequirementIds: ['REQ-001', 'REQ-002', 'REQ-003'],
      note: 'Ordered.',
    },
    blockedRequirements: [
      {
        requirementId: 'REQ-003',
        title: 'Payment provider integration',
        blockingRequirementIds: [],
        reason: 'Missing payment provider selection.',
        suggestedResolution: 'Ask client.',
      },
    ],
    independentRequirements: [],
    summary: {
      totalRequirements: 3,
      critical: 2,
      high: 1,
      medium: 0,
      low: 0,
      deferred: 0,
      needsReview: 2,
      blocked: 1,
      independent: 0,
      cyclesDetected: 0,
      validationIssues: 0,
    },
    warnings: [],
    meta: {
      analysisMode: 'deep',
      provider: 'mock',
      model: 'gemini-helium',
      promptVersion: '1.0.0',
      generatedAt: '2026-12-28T06:05:00.000Z',
      weightsUsed: { businessValue: 0.35, userImpact: 0.3, risk: 0.2, urgency: 0.15 },
      invalidIdsRemoved: 0,
      duplicatesRemoved: 0,
    },
    isStale: false,
  };

  const normalizedBrief = normalizeProjectBriefOutput(
    {
      executiveSummaryNarrative: 'Online store brief.',
      overviewDescription: 'Online store overview.',
      keyCapabilities: ['Product browsing', 'Shopping cart'],
      businessObjectives: [],
      workflowNarratives: [],
      technicalRecommendations: [],
      recommendations: [],
    },
    {
      originalRequest: REQUEST,
      projectContext,
      discoveryData,
      verificationReport,
      refinementReport,
      prioritisationReport,
      analysisMode: 'deep',
    },
  );

  const projectBrief: StructuredProjectBrief = {
    ...normalizedBrief,
    runId: 'run-p9',
    meta: {
      analysisMode: 'deep',
      provider: 'mock',
      model: 'gemini-helium',
      promptVersion: '1.0.0',
      generatedAt: '2026-12-28T06:10:00.000Z',
      invalidReferencesRemoved: 0,
      duplicatesRemoved: 0,
    },
    isStale: false,
    staleReasons: [],
  };

  return {
    originalRequest: REQUEST,
    projectContext,
    discoveryData,
    verificationReport,
    refinementReport,
    prioritisationReport,
    projectBrief,
    analysisMode: 'deep',
    runId: 'run-p9',
  };
}

function validRawDelivery() {
  return {
    deliverables: [
      {
        tempKey: 'D1',
        parentTempKey: null,
        title: 'Online Store Web Application',
        description: 'Main storefront platform.',
        category: 'Web Application',
        classification: 'established' as const,
        relatedRequirementIds: ['REQ-001', 'REQ-999'], // fabricated ref tested
        relatedAcceptanceCriteriaIds: ['AC-001-01', 'AC-FAKE'],
        assumptions: [],
        exclusions: [],
        completionConditions: [
          { statement: 'Products are displayed.', status: 'established' as const },
          { statement: 'Extra analytics dashboard ready.', status: 'proposed' as const },
        ],
        rationale: 'Core requested store.',
      },
      {
        tempKey: 'D2',
        parentTempKey: 'D1',
        title: 'Shopping Cart & Checkout Flow',
        description: 'Cart and checkout component.',
        category: 'Web Application',
        classification: 'established' as const,
        relatedRequirementIds: ['REQ-002'],
        relatedAcceptanceCriteriaIds: [],
        assumptions: [],
        exclusions: [],
        completionConditions: [{ statement: 'Cart holds selected items.', status: 'established' as const }],
        rationale: 'Decomposed child deliverable.',
      },
      {
        tempKey: 'D3',
        parentTempKey: null,
        title: 'Payment Provider Integration',
        description: 'Third-party payment connector.',
        category: 'API and Integrations',
        // Claims out_of_scope falsely — must be downgraded to unresolved!
        classification: 'out_of_scope' as const,
        relatedRequirementIds: ['REQ-003'],
        relatedAcceptanceCriteriaIds: [],
        assumptions: [],
        exclusions: [],
        completionConditions: [{ statement: 'Payments process.', status: 'established' as const }],
        rationale: 'Missing provider details.',
      },
      {
        tempKey: 'D4',
        parentTempKey: null,
        title: 'Mobile App',
        description: 'Native mobile app.',
        category: 'Mobile Application',
        // Genuinely excluded in original request!
        classification: 'out_of_scope' as const,
        relatedRequirementIds: [],
        relatedAcceptanceCriteriaIds: [],
        assumptions: [],
        exclusions: ['Excluded by client request.'],
        completionConditions: [],
        rationale: 'Explicitly excluded.',
      },
    ],
    questions: [
      {
        questionTitle: 'Payment gateway selection',
        questionText: 'Which payment gateway should be integrated?',
        category: 'Data and Integrations',
        relatedRequirementIds: ['REQ-003'],
        relatedDeliverableTempKeys: ['D3', 'D-GHOST'],
        originatingIssueIds: ['MISS-001', 'ISS-FAKE'],
        priority: 'critical' as const,
        urgency: 'critical' as const,
        impactIfUnanswered: 'Blocks checkout payment integration.',
        suggestedAnswerOptions: ['Stripe', 'Razorpay', 'PayPal'],
        rationale: 'Required before integration.',
      },
      {
        questionTitle: 'Online payment provider',
        questionText: 'Which online payment provider do you want to use?',
        category: 'Data and Integrations',
        relatedRequirementIds: ['REQ-003'],
        relatedDeliverableTempKeys: ['D3'],
        originatingIssueIds: ['MISS-001'],
        priority: 'high' as const,
        urgency: 'high' as const,
        impactIfUnanswered: 'Blocks checkout.',
        suggestedAnswerOptions: [],
        rationale: 'Duplicate concept test.',
      },
    ],
    definitionOfDone: [
      {
        title: 'Product browsing tested',
        description: 'Verify shoppers can browse catalog items.',
        level: 'requirement' as const,
        relatedRequirementIds: ['REQ-001'],
        relatedDeliverableTempKeys: ['D1'],
        relatedAcceptanceCriteriaIds: ['AC-001-01'],
        category: 'Quality',
        verificationMethod: 'Functional Testing' as const,
        evidenceRequired: 'Test pass record.',
        priority: 'critical' as const,
        requiresClientApproval: false,
        rationale: 'Confirms REQ-001.',
      },
      {
        title: 'Checkout deliverable ready',
        description: 'Verify cart and checkout deliverable.',
        level: 'deliverable' as const,
        relatedRequirementIds: ['REQ-002'],
        relatedDeliverableTempKeys: ['D2'],
        relatedAcceptanceCriteriaIds: [],
        category: 'Delivery',
        verificationMethod: 'Integration Testing' as const,
        evidenceRequired: 'End-to-end checkout walkthrough.',
        priority: 'high' as const,
        requiresClientApproval: false,
        rationale: 'Depends on catalog deliverable D1.',
      },
      {
        title: 'Final project acceptance',
        description: 'Client accepts completed storefront.',
        level: 'project' as const,
        relatedRequirementIds: ['REQ-001', 'REQ-002'],
        relatedDeliverableTempKeys: ['D1', 'D2'],
        relatedAcceptanceCriteriaIds: [],
        category: 'Acceptance',
        verificationMethod: 'Client Acceptance' as const,
        evidenceRequired: 'Written client sign-off.',
        priority: 'critical' as const,
        requiresClientApproval: false, // normalizer must force true for project-level!
        rationale: 'Confirms release readiness.',
      },
    ],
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

describe('Phase 9 — Project Delivery Normalizer (Groups A–D)', () => {
  it('enforces deliverable classification, decomposition, suggested dependencies, duplicate question detection, 3-level DoD, traceability, and reference sanitization', () => {
    const input = makeUpstreamRequest();
    const result = normalizeProjectDeliveryOutput(validRawDelivery(), input);

    // Group A — Deliverables
    expect(result.summary.totalDeliverables).toBe(4);
    expect(result.deliverables[0]?.deliverableId).toBe('DEL-001');
    expect(result.deliverables[1]?.parentDeliverableId).toBe('DEL-001');
    // Fabricated out_of_scope downgraded to unresolved; genuine exclusion preserved!
    expect(result.deliverables[2]?.classification).toBe('unresolved');
    expect(result.deliverables[3]?.classification).toBe('out_of_scope');
    // Dependencies derived from Phase 7 preserve "suggested" origin
    expect(result.deliverables[1]?.dependencies).toEqual(['DEL-001']);
    expect(result.deliverables[1]?.dependencyOrigin[0]?.origin).toBe('suggested');
    // Completion condition established/proposed separated
    expect(result.deliverables[0]?.completionConditions[0]?.status).toBe('established');
    expect(result.deliverables[0]?.completionConditions[1]?.status).toBe('proposed');
    expect(result.deliverables[0]?.completionConditions[1]?.requiresClientApproval).toBe(true);
    // Downgraded unresolved deliverable cannot have established completion conditions
    expect(result.deliverables[2]?.completionConditions[0]?.status).toBe('proposed');

    // Group B — Client Questions
    expect(result.summary.totalQuestions).toBe(2);
    expect(result.questions[0]?.questionId).toBe('Q-001');
    expect(result.questions[0]?.blocksImplementation).toBe(true);
    expect(result.questions[0]?.blockedRequirementIds).toEqual(['REQ-003']);
    // Never invents deadlines or client answers
    expect(result.questions[0]?.recommendedDecisionDeadline).toBeNull();
    expect(result.questions[0]?.responseStatus).toBe('unanswered');
    expect(result.questions[0]?.clientAnswer).toBeNull();
    // Duplicate question detected WITHOUT silently deleting Q-002!
    expect(result.duplicateQuestions.length).toBeGreaterThanOrEqual(1);
    expect(result.duplicateQuestions[0]?.questionIdA).toBe('Q-001');
    expect(result.duplicateQuestions[0]?.questionIdB).toBe('Q-002');

    // Group C — 3-level Definition of Done
    expect(result.summary.requirementLevelDoD).toBe(1);
    expect(result.summary.deliverableLevelDoD).toBe(1);
    expect(result.summary.projectLevelDoD).toBe(1);
    // Never auto-completed
    expect(result.definitionOfDone.every((d) => d.status === 'not_started')).toBe(true);
    // Project-level DoD always requires client approval
    expect(result.definitionOfDone[2]?.requiresClientApproval).toBe(true);
    // Dependency preconditions attached to deliverable-level DoD
    expect(result.definitionOfDone[1]?.prerequisiteDeliverableIds).toEqual(['DEL-001']);

    // Group D — Integrity & Traceability
    // Removed: REQ-999, AC-FAKE, D-GHOST, ISS-FAKE = 4 invalid references
    expect(result.invalidReferencesRemoved).toBe(4);
    expect(result.deliverables[0]?.relatedRequirementIds).toEqual(['REQ-001']);
    expect(result.deliverables[0]?.relatedAcceptanceCriteriaIds).toEqual(['AC-001-01']);
    expect(result.questions[0]?.originatingIssueIds).toEqual(['MISS-001']);
    // Traceability matrix connects REQ-001 -> AC-001-01, DEL-001, DOD-001
    const row1 = result.traceability.find((r) => r.requirementId === 'REQ-001');
    expect(row1?.acceptanceCriteriaIds).toEqual(['AC-001-01']);
    expect(row1?.deliverableIds).toEqual(['DEL-001']);
    expect(row1?.dodItemIds).toEqual(['DOD-001', 'DOD-003']);
    // All 7 upstream fingerprints populated
    expect(result.sourceFingerprint).toBeTruthy();
    expect(result.contextFingerprint).toBeTruthy();
    expect(result.discoveryFingerprint).toBeTruthy();
    expect(result.verificationFingerprint).toBeTruthy();
    expect(result.refinementFingerprint).toBeTruthy();
    expect(result.prioritisationFingerprint).toBeTruthy();
    expect(result.briefFingerprint).toBeTruthy();
  });
});

describe('Phase 9 — POST /api/v1/analyses/generate-project-delivery route (Group F)', () => {
  it('returns 200 with schema-valid ProjectDeliveryReport', async () => {
    const app = createApp({ llmProvider: makeProvider(JSON.stringify(validRawDelivery())) });
    const response = await app.request('/api/v1/analyses/generate-project-delivery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeUpstreamRequest()),
    });
    expect(response.status).toBe(200);
    const body = generateProjectDeliveryResponseSchema.parse(await response.json());
    expect(body.success).toBe(true);
    expect(body.data.deliveryId).toMatch(/^DLV-/);
  });

  it('rejects 415, 400 invalid JSON, 400 validation error, and 413 oversized payload', async () => {
    const app = createApp({ llmProvider: makeProvider(JSON.stringify(validRawDelivery())) });

    expect(
      (
        await app.request('/api/v1/analyses/generate-project-delivery', {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: 'hi',
        })
      ).status,
    ).toBe(415);

    expect(
      (
        await app.request('/api/v1/analyses/generate-project-delivery', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{broken',
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await app.request('/api/v1/analyses/generate-project-delivery', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ originalRequest: '' }),
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await app.request('/api/v1/analyses/generate-project-delivery', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Content-Length': '1200000' },
          body: '{}',
        })
      ).status,
    ).toBe(413);
  });

  it.each([
    ['LLM_RATE_LIMITED', 429],
    ['LLM_UNAVAILABLE', 503],
    ['LLM_TIMEOUT', 504],
    ['LLM_INCOMPLETE_RESPONSE', 502],
  ] as const)('maps provider error %s to HTTP %i', async (code, statusCode) => {
    const failing: LLMProvider = {
      name: 'mock-gemini',
      model: 'gemini-helium',
      generateStructuredJson: vi.fn().mockRejectedValue(
        new LLMProviderError({ code, message: `Simulated ${code}`, statusCode, retryable: false }),
      ),
    };
    const app = createApp({ llmProvider: failing });
    const res = await app.request('/api/v1/analyses/generate-project-delivery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeUpstreamRequest()),
    });
    expect(res.status).toBe(statusCode);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(code);
  });

  it('returns 502 for malformed JSON and Zod schema errors', async () => {
    const r1 = await createApp({ llmProvider: makeProvider('not json') }).request(
      '/api/v1/analyses/generate-project-delivery',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(makeUpstreamRequest()),
      },
    );
    expect(r1.status).toBe(502);
    expect(apiErrorResponseSchema.parse(await r1.json()).error.code).toBe('LLM_INVALID_JSON');

    const r2 = await createApp({
      llmProvider: makeProvider(JSON.stringify({ deliverables: 'bad' })),
    }).request('/api/v1/analyses/generate-project-delivery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeUpstreamRequest()),
    });
    expect(r2.status).toBe(502);
    expect(apiErrorResponseSchema.parse(await r2.json()).error.code).toBe(
      'LLM_SCHEMA_VALIDATION_ERROR',
    );
  });
});
