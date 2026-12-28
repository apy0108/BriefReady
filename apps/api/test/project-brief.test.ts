import {
  apiErrorResponseSchema,
  generateProjectBriefResponseSchema,
} from '@briefready/schemas';
import type {
  DiscoveredRequirement,
  GenerateProjectBriefRequest,
  ProjectContext,
  RequirementDiscoveryData,
  RequirementPrioritisationReport,
  RequirementRefinementReport,
} from '@briefready/shared-types';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/index.js';
import { type LLMProvider, LLMProviderError } from '../src/providers/llm/llm-provider.interface.js';
import { EvidenceVerificationService } from '../src/services/evidence-verification/evidence-verification.service.js';
import { normalizeProjectBriefOutput } from '../src/services/project-brief/project-brief.normalizer.js';

const BASE_REQUEST =
  'I need a personal portfolio website to showcase my projects, skills and contact information. Clean and modern design that works on mobile and desktop. Do not include a blog or e-commerce checkout.';

function makeContext(): ProjectContext {
  return {
    projectTitle: 'Personal Portfolio Website',
    projectType: 'Portfolio website',
    domain: 'Creative & Personal Branding',
    subdomain: null,
    primaryObjective: {
      description: 'Showcase projects, skills, and contact details online.',
      problemAddressed: 'No central online portfolio exists.',
      intendedOutcome: 'Prospective clients can review work and reach out.',
      basis: 'explicit',
      evidence: 'showcase my projects, skills and contact information',
    },
    targetUsers: [
      {
        name: 'Prospective clients and recruiters',
        description: 'Visitors evaluating portfolio work.',
        basis: 'inferred',
        evidence: null,
      },
    ],
    secondaryUsers: [],
    stakeholders: [
      {
        name: 'Portfolio owner',
        description: 'Approves design, content, and launch.',
        basis: 'explicit',
        evidence: 'my projects',
      },
    ],
    primaryWorkflows: [
      {
        name: 'Browse projects and contact owner',
        description: 'Visitor reviews showcased projects and submits an inquiry.',
        actors: ['Visitor'],
        input: 'Project selection',
        output: 'Contact inquiry sent',
        basis: 'explicit',
        evidence: 'showcase my projects, skills and contact information',
      },
    ],
    coreConcepts: [],
    projectCharacteristics: [],
    contextualConsiderations: [],
    unknowns: [
      {
        topic: 'Hosting provider',
        description: 'Client did not state where the website will be hosted.',
      },
    ],
  };
}

function makeReq(
  id: string,
  title: string,
  requirementType: DiscoveredRequirement['requirementType'],
  status: DiscoveredRequirement['status'],
  quote: string | null,
): DiscoveredRequirement {
  return {
    id,
    title,
    description: `${title} description.`,
    category: requirementType === 'non_functional' ? 'Design & Compatibility' : 'Core',
    requirementType,
    status,
    basis: status === 'confirmed' || status === 'unclear' ? 'explicit' : 'inferred',
    evidence: quote ? { quote, source: 'original_request' } : null,
    reasoning: 'Derived from request.',
    importance: status === 'confirmed' ? 'high' : 'medium',
    decisionNeeded: status !== 'confirmed',
    dependencies: [],
    suggestedApproach: null,
  };
}

function makeUpstreamRequest(originalRequest = BASE_REQUEST): GenerateProjectBriefRequest {
  const reqs: DiscoveredRequirement[] = [
    makeReq('REQ-001', 'Projects showcase', 'functional', 'confirmed', 'showcase my projects'),
    makeReq('REQ-002', 'Contact information', 'functional', 'confirmed', 'contact information'),
    makeReq(
      'REQ-003',
      'Mobile and desktop responsiveness',
      'non_functional',
      'confirmed',
      'works on mobile and desktop',
    ),
    makeReq('REQ-004', 'Technology stack selection', 'technical', 'missing', null),
    makeReq('REQ-005', 'Hosting setup', 'operational', 'inferred', null),
  ];

  const discoveryData: RequirementDiscoveryData = {
    projectScope: {
      problemStatement: 'Showcase work online.',
      expectedOutcome: 'Live responsive portfolio.',
      targetUsersSummary: 'Visitors and recruiters.',
      coreActivities: ['View projects', 'Contact owner'],
      explicitlyIncluded: ['Projects showcase', 'Contact information'],
      potentiallyOutOfScope: ['User accounts'],
    },
    discoveredRequirements: reqs,
    discoverySummary: {
      totalRequirements: reqs.length,
      confirmed: 3,
      unclear: 0,
      inferred: 1,
      missing: 1,
      ambiguities: 0,
      contradictions: 0,
      missingInformation: 1,
    },
    importantDecisions: ['Confirm contact delivery method (email link vs form).'],
    missingInformation: [
      {
        id: 'MISS-001',
        topic: 'Hosting & domain ownership',
        whyItMatters: 'Needed before launch.',
        implementationImpact: 'Deployment setup depends on provider.',
        clarificationQuestion: 'Do you already have a domain and hosting account?',
        severity: 'medium',
      },
    ],
    ambiguities: [],
    dependencyInsights: [],
    contradictions: [],
    risksAndConstraints: [
      {
        id: 'RSK-001',
        title: 'Delayed content delivery',
        kind: 'risk',
        description: 'Project descriptions and images are not yet provided.',
        severity: 'medium',
        basis: 'inferred',
        evidence: null,
        mitigationSuggestion: 'Request final assets before build kickoff.',
      },
      {
        id: 'CON-001',
        title: 'Responsive viewport support',
        kind: 'constraint',
        description: 'Must support both mobile and desktop screens.',
        severity: 'high',
        basis: 'explicit',
        evidence: { quote: 'works on mobile and desktop', source: 'original_request' },
        mitigationSuggestion: null,
      },
    ],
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

  const verificationService = new EvidenceVerificationService();
  const verificationReport = verificationService.verify({
    originalRequest,
    projectContext: makeContext(),
    discoveryData,
  });

  const sourceFingerprint = computeSourceFingerprint(originalRequest);
  const refinementReport: RequirementRefinementReport = {
    runId: 'run-p8',
    sourceFingerprint,
    verificationFingerprint: sourceFingerprint,
    refinedRequirements: reqs.map((r) => ({
      id: `REF-${r.id}`,
      originalRequirementId: r.id,
      title: r.title,
      refinedTitle: r.title,
      originalDescription: r.description,
      refinedDescription: `Refined: ${r.description}`,
      requirementCategory: r.category,
      requirementType: r.requirementType,
      additionalDimensions: [],
      originalClassification: r.status,
      refinementStatus: 'refined',
      evidenceStatus: r.status === 'confirmed' ? 'VERIFIED' : 'UNVERIFIED',
      qualityAssessment: {
        clarity: { score: 4, explanation: 'Clear.' },
        completeness: { score: 3, explanation: 'Adequate.' },
        consistency: { score: 4, explanation: 'Consistent.' },
        testability: { score: 4, explanation: 'Testable.' },
        feasibility: { score: 4, explanation: 'Feasible.' },
        traceability: { score: 4, explanation: 'Traceable.' },
        atomicity: { score: 4, explanation: 'Atomic.' },
        unambiguity: { score: 4, explanation: 'Clear.' },
      },
      qualityIssues: [],
      atomicityStatus: 'atomic',
      parentRequirementId: null,
      duplicateCandidates: [],
      dependencies: r.id === 'REQ-003' ? ['REQ-001'] : [],
      clarificationNeeded: r.decisionNeeded,
      clarificationQuestion: null,
      clarificationWhyItMatters: null,
      implementationImpact: null,
      proposedAcceptanceCriteria:
        r.id === 'REQ-001'
          ? [
              {
                id: 'AC-001',
                statement: 'Projects are displayed with client-provided titles and summaries.',
                status: 'proposed',
                requiresClientApproval: false, // normalizer must enforce true for proposed!
                basisNote: 'Proposed for review.',
              },
            ]
          : [],
      evidenceIds: r.status === 'confirmed' ? ['EVD-001'] : [],
      sourceIds: ['SRC-001'],
      refinementRationale: 'Clarified wording.',
      requiresClientApproval: r.status !== 'confirmed',
    })),
    duplicateCandidates: [],
    conflicts: [],
    summary: {
      totalAssessed: reqs.length,
      needingRefinement: 2,
      readyForReview: 3,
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
      provider: 'gemini',
      model: 'gemini-helium',
      promptVersion: '1.0.0',
      refinedAt: '2026-12-28T06:00:00.000Z',
      invalidIdsRemoved: 0,
      deterministicDuplicatesAdded: 0,
    },
    isStale: false,
  };

  const prioritisationReport: RequirementPrioritisationReport = {
    runId: 'run-p8',
    sourceFingerprint,
    verificationFingerprint: sourceFingerprint,
    refinementFingerprint: sourceFingerprint,
    assessments: [
      {
        requirementId: 'REQ-001',
        title: 'Projects showcase',
        businessValue: { score: 5, explanation: 'Core.' },
        userImpact: { score: 5, explanation: 'High.' },
        risk: { score: 2, explanation: 'Low.' },
        urgency: { score: 5, explanation: 'Immediate.' },
        effort: 'medium',
        effortExplanation: 'Standard layout.',
        priorityScore: 4.4,
        scoreBreakdown: 'Weighted.',
        priority: 'critical',
        priorityRationale: 'Core portfolio deliverable.',
        moscow: 'must_have',
        moscowRationale: 'Required.',
        evidenceConfidence: 'VERIFIED',
        clarificationRequired: false,
        recommendedStage: 'Foundation',
        stageRationale: 'Build first.',
        isBlocked: false,
        isIndependent: true,
      },
      {
        requirementId: 'REQ-002',
        title: 'Contact information',
        businessValue: { score: 5, explanation: 'Lead generation.' },
        userImpact: { score: 4, explanation: 'High.' },
        risk: { score: 2, explanation: 'Low.' },
        urgency: { score: 4, explanation: 'Early.' },
        effort: 'small',
        effortExplanation: 'Simple section.',
        priorityScore: 3.95,
        scoreBreakdown: 'Weighted.',
        priority: 'high',
        priorityRationale: 'Enables outreach.',
        moscow: 'must_have',
        moscowRationale: 'Requested.',
        evidenceConfidence: 'VERIFIED',
        clarificationRequired: false,
        recommendedStage: 'Core Functionality',
        stageRationale: 'Early stage.',
        isBlocked: false,
        isIndependent: true,
      },
    ],
    dependencyGraph: {
      nodes: [],
      edges: [
        {
          id: 'DEP-001',
          sourceId: 'REQ-003',
          targetId: 'REQ-001',
          relationshipType: 'depends_on',
          explanation: 'Responsive styling validates against showcase layout.',
          evidenceBasis: 'Layout flow.',
          confidence: 'medium',
          origin: 'suggested',
          requiresHumanConfirmation: true,
        },
      ],
      cycles: [],
      validationIssues: [],
    },
    implementationSequence: {
      stages: [
        {
          order: 1,
          stageName: 'Foundation',
          description: 'Core showcase and contact section.',
          items: [
            {
              requirementId: 'REQ-001',
              title: 'Projects showcase',
              priority: 'critical',
              effort: 'medium',
              stageName: 'Foundation',
              reason: 'Core feature.',
              prerequisites: [],
              enables: ['REQ-003'],
              isBlocked: false,
              clarificationRequired: false,
            },
          ],
        },
      ],
      orderedRequirementIds: ['REQ-001'],
      note: 'Order follows verified dependencies.',
    },
    blockedRequirements: [],
    independentRequirements: [],
    summary: {
      totalRequirements: 2,
      critical: 1,
      high: 1,
      medium: 0,
      low: 0,
      deferred: 0,
      needsReview: 0,
      blocked: 0,
      independent: 2,
      cyclesDetected: 0,
      validationIssues: 0,
    },
    warnings: [],
    meta: {
      analysisMode: 'deep',
      provider: 'gemini',
      model: 'gemini-helium',
      promptVersion: '1.0.0',
      generatedAt: '2026-12-28T06:05:00.000Z',
      weightsUsed: { businessValue: 0.35, userImpact: 0.3, risk: 0.2, urgency: 0.15 },
      invalidIdsRemoved: 0,
      duplicatesRemoved: 0,
    },
    isStale: false,
  };

  return {
    originalRequest,
    projectContext: makeContext(),
    discoveryData,
    verificationReport,
    refinementReport,
    prioritisationReport,
    approvalOverrides: { 'REQ-001': 'approved' },
    analysisMode: 'deep',
    runId: 'run-p8',
  };
}

function validRawOutput() {
  return {
    executiveSummaryNarrative:
      'The client requests a responsive personal portfolio website to showcase projects, skills, and contact details.',
    overviewDescription:
      'A clean, modern portfolio site tailored for desktop and mobile visitors.',
    keyCapabilities: ['Projects showcase', 'Contact information', 'Projects showcase'], // duplicate tested
    businessObjectives: [
      {
        title: 'Showcase creative work',
        description: 'Present projects and skills clearly.',
        businessValue: 'Supports client acquisition.',
        relatedRequirementIds: ['REQ-001', 'REQ-999'], // invalid ID tested
      },
      {
        title: 'Showcase creative work', // duplicate objective tested
        description: 'Duplicate entry.',
        businessValue: 'Duplicate.',
        relatedRequirementIds: [],
      },
    ],
    workflowNarratives: [
      {
        name: 'Browse projects and contact owner',
        preconditions: 'Portfolio content is published.',
        mainSteps: ['Open portfolio', 'Review projects', 'Use contact details'],
        relatedRequirementIds: ['REQ-001', 'REQ-002', 'REQ-888'], // invalid ID tested
        unresolvedDecisions: ['Email link vs contact form'],
      },
    ],
    technicalRecommendations: [
      {
        area: 'Technology Stack',
        recommendation: 'Evaluate a lightweight static-first web framework after client alignment.',
      },
    ],
    recommendations: ['Confirm project copy and image assets before build kickoff.'],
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

describe('Phase 8 — Project Brief Normalizer (evidence & integrity rules)', () => {
  it('hydrates all 14 sections deterministically, separates scope accurately, enforces proposed criteria approval, and cleans invalid/duplicate refs', () => {
    const input = makeUpstreamRequest();
    const result = normalizeProjectBriefOutput(validRawOutput(), input);

    // All 14 sections count
    expect(result.summary.sectionCount).toBe(14);
    expect(result.summary.totalRequirements).toBe(5);
    expect(result.summary.criticalAndHighCount).toBe(2);

    // Scope separation: missing/inferred NEVER go into outOfScope!
    expect(result.scope.inScope.map((i) => i.requirementIds).flat()).toEqual(
      expect.arrayContaining(['REQ-001', 'REQ-002', 'REQ-003']),
    );
    expect(result.scope.outOfScope.length).toBeGreaterThanOrEqual(1);
    expect(result.scope.outOfScope[0]?.text.toLowerCase()).toContain('blog');
    expect(result.scope.notYetDecided.map((i) => i.requirementIds).flat()).toEqual(
      expect.arrayContaining(['REQ-004', 'REQ-005']),
    );
    // "User accounts" from potentiallyOutOfScope stays in notYetDecided, not outOfScope
    expect(
      result.scope.notYetDecided.some((i) => i.text.toLowerCase().includes('user accounts')),
    ).toBe(true);
    expect(
      result.scope.outOfScope.some((i) => i.text.toLowerCase().includes('user accounts')),
    ).toBe(false);

    // Functional vs non-functional partition preserves IDs, priorities, verification, approvalOverrides
    expect(result.functionalRequirements.map((r) => r.requirementId)).toEqual([
      'REQ-001',
      'REQ-002',
    ]);
    expect(result.nonFunctionalRequirements.map((r) => r.requirementId)).toEqual([
      'REQ-003',
      'REQ-004',
      'REQ-005',
    ]);
    const req1 = result.functionalRequirements.find((r) => r.requirementId === 'REQ-001');
    expect(req1?.priority).toBe('critical');
    expect(req1?.moscow).toBe('must_have');
    expect(req1?.verificationStatus).toBe('VERIFIED');
    expect(req1?.approvalStatus).toBe('approved');
    // Proposed acceptance criteria MUST always require client approval
    expect(req1?.acceptanceCriteria[0]?.requiresClientApproval).toBe(true);
    expect(result.acceptanceCriteria[0]?.requiresClientApproval).toBe(true);

    // Technical considerations never invent a chosen tech stack
    const stackItem = result.technicalConsiderations.find((t) => t.area === 'Technology Stack');
    expect(stackItem?.status).toBe('undecided');
    const stackRec = result.technicalConsiderations.find((t) => t.status === 'recommendation');
    expect(stackRec?.status).toBe('recommendation');
    expect(stackRec?.basisNote).toContain('Non-binding');

    // Dependencies preserve suggested origin; risks stay needs_review
    expect(result.dependenciesAndConstraints.dependencies[0]?.origin).toBe('suggested');
    expect(result.risksAndMitigations[0]?.reviewStatus).toBe('needs_review');
    expect(result.dependenciesAndConstraints.constraints).toHaveLength(1);

    // Invalid IDs removed (REQ-999, REQ-888) and duplicates removed (capability + objective)
    expect(result.invalidReferencesRemoved).toBe(2);
    expect(result.duplicatesRemoved).toBeGreaterThanOrEqual(2);
    expect(result.businessObjectives).toHaveLength(1);
    expect(result.businessObjectives[0]?.relatedRequirementIds).toEqual(['REQ-001']);
    expect(result.userWorkflows[0]?.relatedRequirementIds).toEqual(['REQ-001', 'REQ-002']);
    expect(result.warnings.some((w) => w.includes('invalid requirement reference'))).toBe(true);

    // All 6 fingerprints populated
    expect(result.sourceFingerprint).toBeTruthy();
    expect(result.contextFingerprint).toBeTruthy();
    expect(result.discoveryFingerprint).toBeTruthy();
    expect(result.verificationFingerprint).toBeTruthy();
    expect(result.refinementFingerprint).toBeTruthy();
    expect(result.prioritisationFingerprint).toBeTruthy();
  });

  it('keeps outOfScope empty when original request contains no explicit exclusions', () => {
    const input = makeUpstreamRequest(
      'I need a personal portfolio website to showcase my projects, skills and contact information.',
    );
    const result = normalizeProjectBriefOutput(validRawOutput(), input);

    expect(result.scope.outOfScope).toHaveLength(0);
    expect(result.scope.notYetDecided.length).toBeGreaterThan(0);
    expect(result.warnings.some((w) => w.includes('No explicit exclusions'))).toBe(true);
  });
});

describe('Phase 8 — POST /api/v1/analyses/generate-project-brief route', () => {
  it('returns 200 with schema-valid StructuredProjectBrief', async () => {
    const app = createApp({ llmProvider: makeProvider(JSON.stringify(validRawOutput())) });
    const response = await app.request('/api/v1/analyses/generate-project-brief', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeUpstreamRequest()),
    });

    expect(response.status).toBe(200);
    const body = generateProjectBriefResponseSchema.parse(await response.json());
    expect(body.success).toBe(true);
    expect(body.data.briefId).toMatch(/^BRIEF-/);
    expect(body.data.summary.sectionCount).toBe(14);
    expect(body.data.isStale).toBe(false);
  });

  it('rejects non-JSON content-type (415), invalid JSON (400), schema error (400), and oversized payload (413)', async () => {
    const app = createApp({ llmProvider: makeProvider(JSON.stringify(validRawOutput())) });

    const r415 = await app.request('/api/v1/analyses/generate-project-brief', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'hello',
    });
    expect(r415.status).toBe(415);

    const r400Json = await app.request('/api/v1/analyses/generate-project-brief', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });
    expect(r400Json.status).toBe(400);

    const r400Schema = await app.request('/api/v1/analyses/generate-project-brief', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ originalRequest: '' }),
    });
    expect(r400Schema.status).toBe(400);

    const r413 = await app.request('/api/v1/analyses/generate-project-brief', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': '950000',
      },
      body: '{}',
    });
    expect(r413.status).toBe(413);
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
        new LLMProviderError({
          code,
          message: `Simulated ${code}`,
          statusCode,
          retryable: false,
        }),
      ),
    };
    const app = createApp({ llmProvider: failing });
    const response = await app.request('/api/v1/analyses/generate-project-brief', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeUpstreamRequest()),
    });

    expect(response.status).toBe(statusCode);
    const body = apiErrorResponseSchema.parse(await response.json());
    expect(body.error.code).toBe(code);
  });

  it('returns 502 when AI returns malformed JSON or invalid schema', async () => {
    const badJsonApp = createApp({ llmProvider: makeProvider('not valid json') });
    const r1 = await badJsonApp.request('/api/v1/analyses/generate-project-brief', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(makeUpstreamRequest()),
    });
    expect(r1.status).toBe(502);
    expect(apiErrorResponseSchema.parse(await r1.json()).error.code).toBe('LLM_INVALID_JSON');

    const badSchemaApp = createApp({
      llmProvider: makeProvider(JSON.stringify({ executiveSummaryNarrative: '' })),
    });
    const r2 = await badSchemaApp.request('/api/v1/analyses/generate-project-brief', {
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
