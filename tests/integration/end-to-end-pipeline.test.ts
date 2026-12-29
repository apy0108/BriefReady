import {
  generateProjectBriefResponseSchema,
  generateProjectDeliveryResponseSchema,
  prioritiseRequirementsResponseSchema,
  projectUnderstandingResponseSchema,
  refineRequirementsResponseSchema,
  requirementDiscoveryResponseSchema,
  verifyEvidenceResponseSchema,
} from '@briefready/schemas';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/index.js';
import type { LLMProvider } from '../../apps/api/src/providers/llm/llm-provider.interface.js';

const ECOMMERCE_REQUEST =
  'I want to build an online store where customers can browse products, search for items, add products to their cart and place orders. Customers should be able to pay online. The store owner should be able to manage products and check orders. The website should work properly on mobile phones and computers.';

const AGRICULTURE_REQUEST =
  'I want to develop a mobile application for farmers that helps them monitor their crops and get useful information about farming. Farmers should be able to upload pictures of their crops and receive information about possible crop diseases. The application should provide weather updates and allow farmers to view suggestions about suitable crops. It should support local languages and work on Android smartphones.\n\nI also want an administrator to manage farmer accounts and monitor application usage. I have not decided which AI model, database or cloud platform should be used.';

function makeRoutedProvider(responses: unknown[]): LLMProvider {
  let idx = 0;
  return {
    name: 'mock-gemini',
    model: 'gemini-helium',
    generateStructuredJson: vi.fn().mockImplementation(async () => {
      const payload = responses[idx++];
      return {
        rawText: JSON.stringify(payload),
        provider: 'mock-gemini',
        model: 'gemini-helium',
      };
    }),
  };
}

describe('Phase 10 — End-to-End Cross-Phase Pipeline Integrity (Mocked Provider Boundary)', () => {
  it('runs Test Case A (E-commerce) through Phases 3 → 9 preserving IDs, evidence, and undecided technical choices', async () => {
    const provider = makeRoutedProvider([
      // Phase 3: ProjectContext
      {
        projectTitle: 'Online Store',
        projectType: 'E-commerce website',
        domain: 'Retail',
        subdomain: null,
        primaryObjective: {
          description: 'Allow customers to browse, search, cart, order, and pay online.',
          problemAddressed: 'Need an online sales channel.',
          intendedOutcome: 'Customers purchase online and owner manages orders.',
          basis: 'explicit',
          evidence: 'build an online store',
        },
        targetUsers: [{ name: 'Customers', basis: 'explicit', evidence: 'customers' }],
        secondaryUsers: [],
        stakeholders: [{ name: 'Store owner', basis: 'explicit', evidence: 'store owner' }],
        primaryWorkflows: [
          {
            name: 'Purchase products',
            description: 'Customer browses, adds to cart, and pays.',
            actors: ['Customers'],
            input: 'Product selection',
            output: 'Order placed',
            basis: 'explicit',
            evidence: 'place orders',
          },
        ],
        coreConcepts: [{ name: 'Products', basis: 'explicit', evidence: 'browse products' }],
        projectCharacteristics: [
          { name: 'Responsive web', basis: 'explicit', evidence: 'mobile phones and computers' },
        ],
        contextualConsiderations: [],
        unknowns: [
          { topic: 'Payment gateway', description: 'Client did not select a payment provider.' },
          { topic: 'Shipping provider', description: 'Fulfilment workflow not described.' },
        ],
      },
      // Phase 4: Requirement Discovery
      {
        projectScope: {
          problemStatement: 'Sell products online.',
          expectedOutcome: 'Responsive storefront.',
          targetUsersSummary: 'Customers and store owner.',
          coreActivities: ['Browse products', 'Manage orders'],
          explicitlyIncluded: ['Product browsing', 'Online payment'],
          potentiallyOutOfScope: ['Shipping carrier integration'],
        },
        discoveredRequirements: [
          {
            id: 'REQ-001',
            title: 'Product browsing and search',
            description: 'Customers browse and search items.',
            category: 'Catalog',
            requirementType: 'functional',
            status: 'confirmed',
            basis: 'explicit',
            evidence: { quote: 'browse products, search for items', source: 'original_request' },
            reasoning: 'Explicitly requested.',
            importance: 'critical',
            decisionNeeded: false,
            dependencies: [],
            suggestedApproach: null,
          },
          {
            id: 'REQ-002',
            title: 'Online payment provider',
            description: 'Online payment capability; gateway provider undecided.',
            category: 'Payments',
            requirementType: 'integration',
            status: 'missing',
            basis: 'inferred',
            evidence: null,
            reasoning: 'Provider not specified.',
            importance: 'critical',
            decisionNeeded: true,
            dependencies: ['REQ-001'],
            suggestedApproach: null,
          },
        ],
        importantDecisions: ['Select payment gateway provider.'],
        missingInformation: [
          {
            id: 'MISS-001',
            topic: 'Payment gateway provider',
            whyItMatters: 'Blocks online payment integration.',
            implementationImpact: 'Checkout integration cannot start.',
            clarificationQuestion: 'Which payment gateway provider should be used?',
            severity: 'high',
          },
        ],
        ambiguities: [],
        dependencyInsights: [],
        contradictions: [],
        risksAndConstraints: [],
      },
      // Phase 6: Requirement Refinement
      {
        refinedRequirements: [
          {
            id: 'REF-REQ-001',
            originalRequirementId: 'REQ-001',
            refinedTitle: 'Product Browsing and Search',
            refinedDescription: 'Customers can browse available products and search for items.',
            requirementCategory: 'Catalog',
            requirementType: 'functional',
            additionalDimensions: [],
            refinementStatus: 'refined',
            qualityAssessment: {
              clarity: { score: 4, explanation: 'Clear.' },
              completeness: { score: 4, explanation: 'Good.' },
              consistency: { score: 4, explanation: 'Consistent.' },
              testability: { score: 4, explanation: 'Testable.' },
              feasibility: { score: 4, explanation: 'Feasible.' },
              traceability: { score: 5, explanation: 'Exact quote verified.' },
              atomicity: { score: 3, explanation: 'Combines browse and search.' },
              unambiguity: { score: 4, explanation: 'Clear.' },
            },
            qualityIssues: [],
            atomicityStatus: 'compound',
            parentRequirementId: null,
            dependencies: [],
            clarificationNeeded: false,
            clarificationQuestion: null,
            clarificationWhyItMatters: null,
            implementationImpact: null,
            proposedAcceptanceCriteria: [
              {
                statement: 'Customers can browse products and search items.',
                status: 'proposed',
                basisNote: 'Proposed for client approval.',
              },
            ],
            refinementRationale: 'Clarified scope.',
            requiresClientApproval: true,
          },
        ],
        duplicateCandidates: [],
        conflicts: [],
      },
      // Phase 7: Prioritisation
      {
        assessments: [
          {
            requirementId: 'REQ-001',
            businessValue: { score: 5, explanation: 'Core.' },
            userImpact: { score: 5, explanation: 'All buyers.' },
            risk: { score: 2, explanation: 'Low.' },
            urgency: { score: 5, explanation: 'First.' },
            effort: 'medium',
            effortExplanation: 'Catalog UI.',
            priorityRationale: 'Foundation.',
            moscow: 'must_have',
            moscowRationale: 'Core.',
            recommendedStage: 'Foundation',
            stageRationale: 'First.',
          },
          {
            requirementId: 'REQ-002',
            businessValue: { score: 5, explanation: 'Sales.' },
            userImpact: { score: 5, explanation: 'Buyers.' },
            risk: { score: 5, explanation: 'High.' },
            urgency: { score: 4, explanation: 'Early.' },
            effort: 'large',
            effortExplanation: 'Gateway integration.',
            priorityRationale: 'Needs provider decision.',
            moscow: 'must_have',
            moscowRationale: 'Stated payment requirement.',
            recommendedStage: 'Integrations',
            stageRationale: 'After provider decision.',
          },
        ],
        dependencies: [
          {
            sourceId: 'REQ-002',
            targetId: 'REQ-001',
            relationshipType: 'depends_on',
            explanation: 'Payments follow product catalog.',
            evidenceBasis: 'Order workflow.',
            confidence: 'high',
            origin: 'suggested',
          },
        ],
      },
      // Phase 8: Project Brief
      {
        executiveSummaryNarrative: 'Responsive online store enabling browsing, ordering, and payment.',
        overviewDescription: 'Storefront for customers and management portal for store owner.',
        keyCapabilities: ['Product browsing and search'],
        businessObjectives: [],
        workflowNarratives: [],
        technicalRecommendations: [],
        recommendations: ['Confirm payment gateway before integration.'],
      },
      // Phase 9: Deliverables, Questions & DoD
      {
        deliverables: [
          {
            tempKey: 'D1',
            parentTempKey: null,
            title: 'Storefront Web Application',
            description: 'Responsive online store interface.',
            category: 'Web Application',
            classification: 'established',
            relatedRequirementIds: ['REQ-001'],
            relatedAcceptanceCriteriaIds: [],
            assumptions: [],
            exclusions: [],
            completionConditions: [
              { statement: 'Browse and search work on mobile and desktop.', status: 'established' },
            ],
            rationale: 'Backed by confirmed REQ-001.',
          },
          {
            tempKey: 'D2',
            parentTempKey: null,
            title: 'Payment Integration',
            description: 'Gateway integration pending selection.',
            category: 'API and Integrations',
            classification: 'unresolved',
            relatedRequirementIds: ['REQ-002'],
            relatedAcceptanceCriteriaIds: [],
            assumptions: [],
            exclusions: [],
            completionConditions: [],
            rationale: 'Provider undecided.',
          },
        ],
        questions: [
          {
            questionTitle: 'Payment gateway choice',
            questionText: 'Which online payment gateway should we integrate?',
            category: 'Data and Integrations',
            relatedRequirementIds: ['REQ-002'],
            relatedDeliverableTempKeys: ['D2'],
            originatingIssueIds: ['MISS-001'],
            priority: 'critical',
            urgency: 'critical',
            impactIfUnanswered: 'Blocks checkout.',
            suggestedAnswerOptions: [],
            rationale: 'Not specified in request.',
          },
        ],
        definitionOfDone: [
          {
            title: 'Product browsing & search verified',
            description: 'Verify catalog browse and search.',
            level: 'requirement',
            relatedRequirementIds: ['REQ-001'],
            relatedDeliverableTempKeys: ['D1'],
            relatedAcceptanceCriteriaIds: [],
            category: 'Quality',
            verificationMethod: 'Functional Testing',
            evidenceRequired: 'Test pass record.',
            priority: 'critical',
            requiresClientApproval: false,
            rationale: 'REQ-001 verification.',
          },
          {
            title: 'Client acceptance sign-off',
            description: 'Store owner reviews storefront.',
            level: 'project',
            relatedRequirementIds: ['REQ-001'],
            relatedDeliverableTempKeys: ['D1'],
            relatedAcceptanceCriteriaIds: [],
            category: 'Acceptance',
            verificationMethod: 'Client Acceptance',
            evidenceRequired: 'Signed approval.',
            priority: 'critical',
            requiresClientApproval: true,
            rationale: 'Final acceptance.',
          },
        ],
      },
    ]);

    const app = createApp({ llmProvider: provider });

    // Phase 3
    const p3Res = await app.request('/api/project-understanding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectRequest: ECOMMERCE_REQUEST, analysisMode: 'deep' }),
    });
    expect(p3Res.status).toBe(200);
    const p3 = projectUnderstandingResponseSchema.parse(await p3Res.json()).data;

    // Phase 4
    const p4Res = await app.request('/api/requirement-discovery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: ECOMMERCE_REQUEST,
        projectContext: p3.projectContext,
        analysisMode: 'deep',
      }),
    });
    expect(p4Res.status).toBe(200);
    const p4 = requirementDiscoveryResponseSchema.parse(await p4Res.json()).data;

    // Phase 5
    const p5Res = await app.request('/api/v1/analyses/verify-evidence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: ECOMMERCE_REQUEST,
        projectContext: p3.projectContext,
        discoveryData: p4,
      }),
    });
    expect(p5Res.status).toBe(200);
    const p5 = verifyEvidenceResponseSchema.parse(await p5Res.json()).data;
    expect(p5.sourceFingerprint).toBe(computeSourceFingerprint(ECOMMERCE_REQUEST));

    // Phase 6
    const p6Res = await app.request('/api/v1/analyses/refine-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: ECOMMERCE_REQUEST,
        projectContext: p3.projectContext,
        discoveryData: p4,
        verificationReport: p5,
        analysisMode: 'deep',
      }),
    });
    expect(p6Res.status).toBe(200);
    const p6 = refineRequirementsResponseSchema.parse(await p6Res.json()).data;

    // Phase 7
    const p7Res = await app.request('/api/v1/analyses/prioritise-requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: ECOMMERCE_REQUEST,
        projectContext: p3.projectContext,
        discoveryData: p4,
        verificationReport: p5,
        refinementReport: p6,
        analysisMode: 'deep',
      }),
    });
    expect(p7Res.status).toBe(200);
    const p7 = prioritiseRequirementsResponseSchema.parse(await p7Res.json()).data;

    // Phase 8
    const p8Res = await app.request('/api/v1/analyses/generate-project-brief', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: ECOMMERCE_REQUEST,
        projectContext: p3.projectContext,
        discoveryData: p4,
        verificationReport: p5,
        refinementReport: p6,
        prioritisationReport: p7,
        analysisMode: 'deep',
      }),
    });
    expect(p8Res.status).toBe(200);
    const p8 = generateProjectBriefResponseSchema.parse(await p8Res.json()).data;
    // Tech stack remains strictly undecided; missing payment provider is NOT out of scope
    expect(p8.technicalConsiderations.find((t) => t.area === 'Technology Stack')?.status).toBe(
      'undecided',
    );
    expect(p8.scope.outOfScope).toHaveLength(0);
    expect(p8.scope.notYetDecided.some((i) => i.requirementIds.includes('REQ-002'))).toBe(true);

    // Phase 9
    const p9Res = await app.request('/api/v1/analyses/generate-project-delivery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: ECOMMERCE_REQUEST,
        projectContext: p3.projectContext,
        discoveryData: p4,
        verificationReport: p5,
        refinementReport: p6,
        prioritisationReport: p7,
        projectBrief: p8,
        analysisMode: 'deep',
      }),
    });
    expect(p9Res.status).toBe(200);
    const p9 = generateProjectDeliveryResponseSchema.parse(await p9Res.json()).data;

    // Cross-phase integrity assertions
    expect(p9.sourceFingerprint).toBe(p5.sourceFingerprint);
    expect(p9.briefFingerprint).toBe(computeSourceFingerprint(JSON.stringify(p8)));
    expect(p9.deliverables[0]?.deliverableId).toBe('DEL-001');
    expect(p9.deliverables[1]?.classification).toBe('unresolved');
    expect(p9.questions[0]?.blocksImplementation).toBe(true);
    expect(p9.questions[0]?.recommendedDecisionDeadline).toBeNull();
    expect(p9.definitionOfDone.every((d) => d.status === 'not_started')).toBe(true);
    expect(p9.traceability.find((r) => r.requirementId === 'REQ-001')?.deliverableIds).toEqual([
      'DEL-001',
    ]);
    expect(p9.traceability.find((r) => r.requirementId === 'REQ-002')?.questionIds).toEqual([
      'Q-001',
    ]);
    // Verify stale detection catches modified upstream fingerprint
    expect(p9.briefFingerprint).not.toBe(
      computeSourceFingerprint(JSON.stringify({ ...p8, isStale: true })),
    );
  });

  it('keeps Test Case B (Agricultural app) unresolved AI model, database, and cloud platform strictly undecided', async () => {
    const provider = makeRoutedProvider([
      {
        projectTitle: 'Farmer Crop Monitoring App',
        projectType: 'Mobile application',
        domain: 'Agriculture',
        subdomain: null,
        primaryObjective: {
          description: 'Help farmers monitor crops, detect diseases, and view weather/crop advice.',
          problemAddressed: null,
          intendedOutcome: 'Actionable farming guidance on Android.',
          basis: 'explicit',
          evidence: 'monitor their crops',
        },
        targetUsers: [{ name: 'Farmers', basis: 'explicit', evidence: 'farmers' }],
        secondaryUsers: [],
        stakeholders: [{ name: 'Administrator', basis: 'explicit', evidence: 'administrator' }],
        primaryWorkflows: [],
        coreConcepts: [],
        projectCharacteristics: [],
        contextualConsiderations: [],
        unknowns: [
          { topic: 'AI model choice', description: 'Explicitly undecided.' },
          { topic: 'Database choice', description: 'Explicitly undecided.' },
          { topic: 'Cloud platform choice', description: 'Explicitly undecided.' },
        ],
      },
      {
        discoveredRequirements: [
          {
            id: 'REQ-001',
            title: 'Crop image upload',
            description: 'Upload crop pictures for disease info.',
            category: 'Core',
            requirementType: 'functional',
            status: 'confirmed',
            basis: 'explicit',
            evidence: { quote: 'upload pictures of their crops', source: 'original_request' },
            reasoning: 'Explicitly stated.',
            importance: 'critical',
            decisionNeeded: false,
            dependencies: [],
            suggestedApproach: null,
          },
          {
            id: 'REQ-002',
            title: 'AI model selection',
            description: 'Client has not decided which AI model to use.',
            category: 'Technical',
            requirementType: 'technical',
            status: 'missing',
            basis: 'inferred',
            evidence: null,
            reasoning: 'Explicitly undecided.',
            importance: 'critical',
            decisionNeeded: true,
            dependencies: [],
            suggestedApproach: null,
          },
          {
            id: 'REQ-003',
            title: 'Database and cloud platform selection',
            description: 'Client has not decided database or cloud platform.',
            category: 'Infrastructure',
            requirementType: 'technical',
            status: 'missing',
            basis: 'inferred',
            evidence: null,
            reasoning: 'Explicitly undecided.',
            importance: 'high',
            decisionNeeded: true,
            dependencies: [],
            suggestedApproach: null,
          },
        ],
        importantDecisions: ['Select AI model', 'Select database', 'Select cloud platform'],
        dependencyInsights: [],
      },
    ]);

    const app = createApp({ llmProvider: provider });
    const p3 = projectUnderstandingResponseSchema.parse(
      await (
        await app.request('/api/project-understanding', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectRequest: AGRICULTURE_REQUEST, analysisMode: 'deep' }),
        })
      ).json(),
    ).data;

    const p4 = requirementDiscoveryResponseSchema.parse(
      await (
        await app.request('/api/requirement-discovery', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            originalRequest: AGRICULTURE_REQUEST,
            projectContext: p3.projectContext,
            analysisMode: 'deep',
          }),
        })
      ).json(),
    ).data;

    const p5 = verifyEvidenceResponseSchema.parse(
      await (
        await app.request('/api/v1/analyses/verify-evidence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            originalRequest: AGRICULTURE_REQUEST,
            projectContext: p3.projectContext,
            discoveryData: p4,
          }),
        })
      ).json(),
    ).data;

    expect(p5.requirementAudits.find((a) => a.requirementId === 'REQ-001')?.verificationStatus).toBe(
      'VERIFIED',
    );
    expect(p5.requirementAudits.find((a) => a.requirementId === 'REQ-002')?.finalClassification).toBe(
      'missing',
    );
    expect(p5.requirementAudits.find((a) => a.requirementId === 'REQ-003')?.finalClassification).toBe(
      'missing',
    );
  });
});
