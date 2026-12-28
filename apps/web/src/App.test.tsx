// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type {
  ProjectUnderstandingData,
  RequirementDiscoveryData,
  RequirementPrioritisationReport,
  RequirementRefinementReport,
  StructuredProjectBrief,
  VerificationAuditReport,
} from '@briefready/shared-types';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { createMockAnalysisService } from '@/services/mock-analysis-service';
import type { EvidenceVerificationClientService } from '@/services/evidence-verification-service';
import type { RequirementPrioritisationClientService } from '@/services/requirement-prioritisation-service';
import type { RequirementRefinementClientService } from '@/services/requirement-refinement-service';
import type { ProjectBriefClientService } from '@/services/project-brief-service';
import type { ProjectUnderstandingService } from '@/services/project-understanding-service';
import type { RequirementDiscoveryService } from '@/services/requirement-discovery-service';

const SAMPLE_LIVE_CONTEXT: ProjectUnderstandingData = {
  projectContext: {
    projectTitle: 'AI-Powered Agricultural Disease Detection Platform',
    projectType: 'AI-powered application',
    domain: 'Agriculture',
    subdomain: 'Crop health and disease detection',
    primaryObjective: {
      description: 'Help farmers identify plant diseases using crop images.',
      problemAddressed: 'Delayed diagnosis of crop diseases',
      intendedOutcome: 'Faster disease identification',
      basis: 'explicit',
      evidence: 'identify plant diseases',
    },
    targetUsers: [{ name: 'Farmers', basis: 'explicit', evidence: 'farmers' }],
    secondaryUsers: [],
    stakeholders: [{ name: 'Agronomists', basis: 'inferred', evidence: null }],
    primaryWorkflows: [
      {
        name: 'Crop Disease Analysis',
        description: 'Farmer uploads crop photos for AI identification.',
        actors: ['Farmers'],
        input: 'Crop images',
        output: 'Disease identification result',
        basis: 'explicit',
        evidence: 'upload crop images',
      },
    ],
    coreConcepts: [{ name: 'Crop images', basis: 'explicit', evidence: 'crop images' }],
    projectCharacteristics: [{ name: 'AI-powered application', basis: 'explicit', evidence: 'AI' }],
    contextualConsiderations: [
      {
        area: 'Image quality',
        reason: 'Field lighting may impact classification quality.',
        basis: 'inferred',
        evidence: null,
      },
    ],
    unknowns: [{ topic: 'Target platform', description: 'Mobile vs. web not specified.' }],
  },
  meta: {
    analysisMode: 'essential',
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    promptVersion: '1.0.0',
    unverifiedEvidenceDowngrades: 0,
  },
};

const SAMPLE_DISCOVERY_DATA: RequirementDiscoveryData = {
  projectScope: {
    problemStatement: 'Farmers struggle to identify crop diseases quickly.',
    expectedOutcome: 'Faster image-based disease identification.',
    targetUsersSummary: 'Farmers and supporting agronomists.',
    coreActivities: ['Upload crop photos', 'Review disease findings'],
    explicitlyIncluded: ['Crop image upload'],
    potentiallyOutOfScope: ['Automated drone capture'],
  },
  discoveredRequirements: [
    {
      id: 'REQ-001',
      title: 'Leaf image upload',
      description: 'Allow farmers to upload crop images for analysis.',
      category: 'Image Intake',
      requirementType: 'functional',
      status: 'confirmed',
      basis: 'explicit',
      evidence: { quote: 'upload crop images', source: 'original_request' },
      reasoning: 'Directly stated in client request.',
      importance: 'high',
      decisionNeeded: false,
      dependencies: [],
      suggestedApproach: null,
    },
    {
      id: 'REQ-002',
      title: 'Treatment recommendation source',
      description: 'Confirm where treatment advice comes from and how it is validated.',
      category: 'Agronomy Content',
      requirementType: 'content',
      status: 'missing',
      basis: 'inferred',
      evidence: null,
      reasoning: 'Not specified; impacts farmer safety and liability.',
      importance: 'critical',
      decisionNeeded: true,
      dependencies: ['REQ-001'],
      suggestedApproach: 'Confirm agronomist review process before launch.',
      clarificationQuestion: 'Which agricultural knowledge source should be used?',
    },
    {
      id: 'REQ-003',
      title: 'Image format validation',
      description: 'Validate uploaded photo format and file size before analysis.',
      category: 'Image Intake',
      requirementType: 'data',
      status: 'inferred',
      basis: 'inferred',
      evidence: null,
      reasoning: 'Derived from photo upload workflow; not explicitly stated.',
      importance: 'medium',
      decisionNeeded: true,
      dependencies: ['REQ-001'],
      suggestedApproach: null,
      parentRequirementId: 'REQ-001',
    },
  ],
  discoverySummary: {
    totalRequirements: 3,
    confirmed: 1,
    unclear: 0,
    inferred: 1,
    missing: 1,
    ambiguities: 1,
    contradictions: 1,
    missingInformation: 1,
  },
  importantDecisions: ['Confirm crop species and agronomist review process.'],
  missingInformation: [
    {
      id: 'MIS-001',
      topic: 'Supported crop species',
      whyItMatters: 'Determines model training scope.',
      implementationImpact: 'Impacts dataset selection and accuracy targets.',
      clarificationQuestion: 'Which crop species must be supported at launch?',
      severity: 'high',
    },
  ],
  ambiguities: [
    {
      id: 'AMB-001',
      originalStatement: 'identify plant diseases',
      statementVerified: true,
      problemExplanation: 'Does not specify disease scope or confidence thresholds.',
      possibleInterpretations: ['Top-1 guess', 'Ranked list with confidence'],
      clarificationQuestion: 'How should uncertain predictions be shown?',
      severity: 'medium',
    },
  ],
  dependencyInsights: [
    {
      fromId: 'REQ-002',
      toId: 'REQ-001',
      relationship: 'Advice validation depends on captured crop images.',
      relationshipType: 'depends_on',
      isSuggested: true,
    },
  ],
  contradictions: [
    {
      id: 'CON-001',
      title: 'Instant diagnosis vs. expert review',
      description: 'Offline speed and mandatory human review may conflict.',
      evidenceQuotes: ['upload crop images'],
      severity: 'medium',
      resolutionNeeded: 'Clarify whether results show before agronomist sign-off.',
    },
  ],
  risksAndConstraints: [
    {
      id: 'RSK-001',
      title: 'Field image quality variability',
      kind: 'risk',
      description: 'Low light or blur may reduce classification reliability.',
      severity: 'high',
      basis: 'inferred',
      evidence: null,
      mitigationSuggestion: 'Show photo framing guidance during upload.',
    },
  ],
  discoveryWarnings: [],
  meta: {
    analysisMode: 'essential',
    provider: 'gemini',
    model: 'gemini-helium',
    promptVersion: '1.0.0',
    unverifiedEvidenceDowngrades: 0,
    duplicatesRemoved: 0,
    invalidDependenciesRemoved: 0,
    circularDependenciesRemoved: 0,
  },
};

function makeDiscoveryService(
  impl?: RequirementDiscoveryService['discover'],
): RequirementDiscoveryService {
  return {
    discover: impl ?? vi.fn().mockResolvedValue(SAMPLE_DISCOVERY_DATA),
  };
}

function makeLiveService(
  impl?: ProjectUnderstandingService['understand'],
): ProjectUnderstandingService {
  return {
    understand: impl ?? vi.fn().mockResolvedValue(SAMPLE_LIVE_CONTEXT),
  };
}

describe('BriefReady Phase 3 live project understanding workflow', () => {
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: 'BriefReady API is running',
          data: { status: 'healthy', service: 'briefready-api' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('validates empty request input and displays an inline error', async () => {
    const user = userEvent.setup();
    render(<App understandingService={makeLiveService()} />);

    await user.click(screen.getByRole('button', { name: /analyse request/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /please paste a client project request/i,
    );
  });

  it('shows loading state and renders live Gemini project context without fake requirement counts', async () => {
    const user = userEvent.setup();
    let resolvePromise!: (value: ProjectUnderstandingData) => void;
    const pendingPromise = new Promise<ProjectUnderstandingData>((resolve) => {
      resolvePromise = resolve;
    });

    render(<App understandingService={makeLiveService(() => pendingPromise)} />);

    await user.type(
      screen.getByLabelText(/client project request/i),
      'Build a platform where farmers can upload crop images and identify plant diseases using AI.',
    );
    await user.click(screen.getByRole('button', { name: /analyse request/i }));

    expect(screen.getByRole('button', { name: /understanding project context/i })).toBeDisabled();

    resolvePromise(SAMPLE_LIVE_CONTEXT);

    expect(
      await screen.findByRole('heading', {
        name: 'AI-Powered Agricultural Disease Detection Platform',
      }),
    ).toBeVisible();
    expect(screen.getByText('Live AI Project Context Analysis')).toBeInTheDocument();
    expect(screen.queryByText('Total Requirements')).not.toBeInTheDocument();
    expect(screen.getByText('Crop Disease Analysis')).toBeInTheDocument();
    expect(screen.getByText('Image quality')).toBeInTheDocument();
    expect(screen.getByText('Target platform')).toBeInTheDocument();
  });

  it('runs Phase 4 Deep Analysis manually (not auto-triggered), shows contradictions/risks, and separates Preliminary vs Deep tabs', async () => {
    const user = userEvent.setup();
    const discoverSpy = vi.fn().mockResolvedValue(SAMPLE_DISCOVERY_DATA);
    render(
      <App
        understandingService={makeLiveService()}
        discoveryService={makeDiscoveryService(discoverSpy)}
      />,
    );

    await user.type(
      screen.getByLabelText(/client project request/i),
      'Build a platform where farmers can upload crop images and identify plant diseases using AI.',
    );
    await user.click(screen.getByRole('button', { name: /analyse request/i }));

    await screen.findByRole('heading', {
      name: 'AI-Powered Agricultural Disease Detection Platform',
    });

    // Stage 2 MUST NOT run automatically.
    expect(discoverSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /^run deep analysis$/i }));

    expect(await screen.findByRole('heading', { name: 'Leaf image upload' })).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'Treatment recommendation source' }),
    ).toBeVisible();
    expect(screen.getByText('Confirm crop species and agronomist review process.')).toBeVisible();
    expect(screen.getByText('Advice validation depends on captured crop images.')).toBeVisible();
    expect(screen.getByText('Instant diagnosis vs. expert review')).toBeVisible();
    expect(screen.getByText('Field image quality variability')).toBeVisible();
    expect(screen.getByText('Project Scope Analysis')).toBeVisible();
    expect(screen.getByText('Not Specified in Original Request')).toBeVisible();
    expect(
      screen.getByText(/require client confirmation before being excluded/i),
    ).toBeVisible();
    expect(screen.queryByText('Potentially Out of Scope')).not.toBeInTheDocument();
    expect(screen.getByText('Supported crop species')).toBeVisible();
    expect(screen.getByText('Detected Ambiguities')).toBeVisible();
    expect(screen.getByText('Depends on')).toBeVisible();
    expect(discoverSpy).toHaveBeenCalledTimes(1);

    // Expand requirement card to inspect evidence quote & rationale.
    await user.click(screen.getByRole('button', { name: /REQ-001/i }));
    expect(screen.getByText(/directly stated in client request/i)).toBeVisible();

    // Filter by category and search input.
    await user.selectOptions(screen.getByLabelText(/filter by category/i), 'Agronomy Content');
    expect(
      screen.getByRole('heading', { name: 'Treatment recommendation source' }),
    ).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Leaf image upload' })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/filter by category/i), 'ALL');
    await user.type(screen.getByLabelText(/search requirements/i), 'format');
    expect(screen.getByRole('heading', { name: 'Image format validation' })).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: 'Treatment recommendation source' }),
    ).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText(/search requirements/i));

    // Switching to Preliminary preserves Stage 1 findings independently.
    await user.click(screen.getByRole('tab', { name: /preliminary \(stage 1\)/i }));
    expect(
      screen.getByRole('heading', { name: 'AI-Powered Agricultural Disease Detection Platform' }),
    ).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Leaf image upload' })).not.toBeInTheDocument();

    // Switching to Deep shows Stage 2 findings.
    await user.click(screen.getByRole('tab', { name: /deep \(stage 2\)/i }));
    expect(screen.getByRole('heading', { name: 'Leaf image upload' })).toBeVisible();
  });

  it('preserves Stage 1 on Stage 2 failure and retries Stage 2 without re-calling Stage 1', async () => {
    const user = userEvent.setup();
    const understandSpy = vi.fn().mockResolvedValue(SAMPLE_LIVE_CONTEXT);
    const discoverSpy = vi
      .fn()
      .mockRejectedValueOnce(new Error('API request limit reached. Please try again later.'))
      .mockResolvedValueOnce(SAMPLE_DISCOVERY_DATA);

    render(
      <App
        understandingService={makeLiveService(understandSpy)}
        discoveryService={makeDiscoveryService(discoverSpy)}
      />,
    );

    await user.type(
      screen.getByLabelText(/client project request/i),
      'Build a platform where farmers can upload crop images and identify plant diseases using AI.',
    );
    await user.click(screen.getByRole('button', { name: /analyse request/i }));
    await screen.findByRole('heading', {
      name: 'AI-Powered Agricultural Disease Detection Platform',
    });

    await user.click(screen.getByRole('button', { name: /^run deep analysis$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /api request limit reached/i,
    );
    // Stage 1 stays visible and intact!
    expect(
      screen.getByRole('heading', { name: 'AI-Powered Agricultural Disease Detection Platform' }),
    ).toBeVisible();
    expect(understandSpy).toHaveBeenCalledTimes(1);

    // Retry deep analysis manually without re-calling Stage 1.
    const retryButtons = screen.getAllByRole('button', { name: /retry deep analysis/i });
    await user.click(retryButtons[0]!);

    expect(await screen.findByRole('heading', { name: 'Leaf image upload' })).toBeVisible();
    expect(understandSpy).toHaveBeenCalledTimes(1);
    expect(discoverSpy).toHaveBeenCalledTimes(2);
  });

  it('preserves user edits made while Stage 2 is running and prevents duplicate submissions', async () => {
    const user = userEvent.setup();
    let resolveStage2!: (value: RequirementDiscoveryData) => void;
    const discoverSpy = vi.fn().mockImplementation(
      () =>
        new Promise<RequirementDiscoveryData>((resolve) => {
          resolveStage2 = resolve;
        }),
    );

    render(
      <App
        understandingService={makeLiveService()}
        discoveryService={makeDiscoveryService(discoverSpy)}
      />,
    );

    await user.type(
      screen.getByLabelText(/client project request/i),
      'Build a platform where farmers can upload crop images and identify plant diseases using AI.',
    );
    await user.click(screen.getByRole('button', { name: /analyse request/i }));
    await screen.findByRole('heading', {
      name: 'AI-Powered Agricultural Disease Detection Platform',
    });

    const deepButton = screen.getByRole('button', { name: /^run deep analysis$/i });
    await user.click(deepButton);

    // Duplicate click while running must not trigger another call.
    const runningButton = screen.getByRole('button', { name: /running deep analysis/i });
    expect(runningButton).toBeDisabled();
    expect(discoverSpy).toHaveBeenCalledTimes(1);

    // Edit working notes while Stage 2 is still in flight.
    const notes = screen.getByLabelText(/working notes/i);
    await user.type(notes, 'Client confirmed pilot runs in Nashik.');

    resolveStage2(SAMPLE_DISCOVERY_DATA);

    expect(await screen.findByRole('heading', { name: 'Leaf image upload' })).toBeVisible();
    expect(screen.getByLabelText(/working notes/i)).toHaveValue(
      'Client confirmed pilot runs in Nashik.',
    );
    expect(screen.getByText(/your edits were preserved/i)).toBeVisible();
  });

  it('runs Phase 5 Evidence Verification, highlights exact quotes, and keeps user review separate', async () => {
    const user = userEvent.setup();
    const requestText =
      'Build a platform where farmers can upload crop images and identify plant diseases using AI.';
    const startOffset = requestText.indexOf('upload crop images');
    const sampleReport: VerificationAuditReport = {
      runId: 'run-test-1',
      sourceFingerprint: computeSourceFingerprint(requestText),
      verifiedAt: '2026-12-28T05:00:00.000Z',
      sources: [
        {
          sourceId: 'SRC-001',
          sourceType: 'original_client_request',
          label: 'Original Client Request',
          content: requestText,
          fingerprint: computeSourceFingerprint(requestText),
          provenance: 'client_original',
          immutable: true,
        },
      ],
      evidenceRecords: [
        {
          evidenceId: 'EVD-001',
          sourceId: 'SRC-001',
          exactQuote: 'upload crop images',
          startOffset,
          endOffset: startOffset + 'upload crop images'.length,
          occurrenceCount: 1,
          otherOccurrences: [],
          evidenceType: 'explicit_quote',
          requirementIds: ['REQ-001'],
          verificationStatus: 'VERIFIED',
        },
      ],
      requirementAudits: [
        {
          requirementId: 'REQ-001',
          requirementTitle: 'Leaf image upload',
          originalClassification: 'confirmed',
          finalClassification: 'confirmed',
          evidenceIds: ['EVD-001'],
          sourceIds: ['SRC-001'],
          evidenceRelationship: 'directly_supports',
          verificationStatus: 'VERIFIED',
          issueIds: [],
          explanation: 'Exact quote verified against SRC-001.',
          verifiedAt: '2026-12-28T05:00:00.000Z',
        },
        {
          requirementId: 'REQ-002',
          requirementTitle: 'Treatment recommendation source',
          originalClassification: 'confirmed',
          finalClassification: 'missing',
          evidenceIds: [],
          sourceIds: [],
          evidenceRelationship: 'no_evidence_available',
          verificationStatus: 'INVALID',
          issueIds: ['ISS-001'],
          explanation: 'Confirmed claim had no quote.',
          verifiedAt: '2026-12-28T05:00:00.000Z',
        },
      ],
      issues: [
        {
          issueId: 'ISS-001',
          issueType: 'UNSUPPORTED_CONFIRMED_CLAIM',
          severity: 'critical',
          requirementId: 'REQ-002',
          evidenceId: null,
          sourceId: 'SRC-001',
          message: 'Treatment recommendation source lacks supporting evidence.',
          recommendedAction: 'Confirm source with the client.',
        },
      ],
      summary: {
        totalRequirementsChecked: 2,
        verified: 1,
        partiallyVerified: 0,
        unverified: 0,
        needsReview: 0,
        invalid: 1,
        classificationInconsistencies: 1,
        unsupportedQuotations: 0,
        missingEvidenceReferences: 1,
        invalidSourcePositions: 0,
        duplicateEvidenceCount: 0,
        contradictoryEvidenceCount: 0,
        overallStatus: 'INVALID',
      },
      isStale: false,
    };

    const verifyService: EvidenceVerificationClientService = {
      verify: vi.fn().mockResolvedValue(sampleReport),
    };

    render(
      <App
        understandingService={makeLiveService()}
        discoveryService={makeDiscoveryService()}
        verificationService={verifyService}
      />,
    );

    await user.type(screen.getByLabelText(/client project request/i), requestText);
    await user.click(screen.getByRole('button', { name: /analyse request/i }));
    await screen.findByRole('heading', {
      name: 'AI-Powered Agricultural Disease Detection Platform',
    });

    await user.click(screen.getByRole('button', { name: /^run deep analysis$/i }));
    await screen.findByRole('heading', { name: 'Leaf image upload' });

    await user.click(screen.getByRole('button', { name: /^verify evidence$/i }));
    expect(
      await screen.findByText('UNSUPPORTED_CONFIRMED_CLAIM'),
    ).toBeVisible();
    expect(screen.getByText('Original Client Request (SRC-001)')).toBeVisible();

    // Test 6: All 3 review decisions must NEVER overwrite deterministic INVALID verification badge.
    await user.click(screen.getByRole('button', { name: /^reviewed$/i }));
    expect(screen.getByText(/user note: reviewed/i)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^accepted as inference$/i }));
    expect(screen.getByText(/user note: accepted as inference/i)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^requires client clarification$/i }));
    expect(screen.getByText(/user note: requires client clarification/i)).toBeVisible();
    expect(screen.getAllByText('Invalid').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('UNSUPPORTED_CONFIRMED_CLAIM')).toBeVisible();

    // Test 8: Expand requirement traceability card to verify quote & offsets.
    const verificationSection = screen.getByRole('region', {
      name: /evidence verification & traceability/i,
    });
    await user.click(
      within(verificationSection).getByRole('button', { name: /REQ-001.*Leaf image upload/i }),
    );
    expect(within(verificationSection).getByText(/offsets \[/i)).toBeVisible();
    expect(
      within(verificationSection).getByRole('button', { name: /highlight in request/i }),
    ).toBeVisible();
  });

  it('Test 5 & 8: shows stale-report warning when sourceFingerprint mismatches and preserves Phase 3/4 on error', async () => {
    const user = userEvent.setup();
    const requestText =
      'Build a platform where farmers can upload crop images and identify plant diseases using AI.';
    const staleReport: VerificationAuditReport = {
      runId: 'run-stale',
      sourceFingerprint: 'fnv1a-0000000000000000-10', // intentionally mismatched
      verifiedAt: '2026-12-28T05:00:00.000Z',
      sources: [],
      evidenceRecords: [],
      requirementAudits: [],
      issues: [],
      summary: {
        totalRequirementsChecked: 0,
        verified: 0,
        partiallyVerified: 0,
        unverified: 0,
        needsReview: 0,
        invalid: 0,
        classificationInconsistencies: 0,
        unsupportedQuotations: 0,
        missingEvidenceReferences: 0,
        invalidSourcePositions: 0,
        duplicateEvidenceCount: 0,
        contradictoryEvidenceCount: 0,
        overallStatus: 'UNVERIFIED',
      },
      isStale: false,
    };

    const verifyService: EvidenceVerificationClientService = {
      verify: vi
        .fn()
        .mockRejectedValueOnce(new Error('Verification service temporarily unavailable.'))
        .mockResolvedValueOnce(staleReport),
    };

    render(
      <App
        understandingService={makeLiveService()}
        discoveryService={makeDiscoveryService()}
        verificationService={verifyService}
      />,
    );

    await user.type(screen.getByLabelText(/client project request/i), requestText);
    await user.click(screen.getByRole('button', { name: /analyse request/i }));
    await screen.findByRole('heading', {
      name: 'AI-Powered Agricultural Disease Detection Platform',
    });
    await user.click(screen.getByRole('button', { name: /^run deep analysis$/i }));
    await screen.findByRole('heading', { name: 'Leaf image upload' });

    // Error state preserves Phase 3 & Phase 4 results intact.
    await user.click(screen.getByRole('button', { name: /^verify evidence$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Verification service temporarily unavailable.',
    );
    expect(
      screen.getByRole('heading', { name: 'AI-Powered Agricultural Disease Detection Platform' }),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Leaf image upload' })).toBeVisible();

    // Retry returns mismatched fingerprint -> UI automatically marks report stale.
    await user.click(screen.getByRole('button', { name: /^verify evidence$/i }));
    expect(await screen.findByText(/this verification report is stale/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /re-verify now/i })).toBeVisible();
  });

  it('runs Phase 6 Requirement Refinement, supports manual edit, approval workflow, and duplicate review', async () => {
    const user = userEvent.setup();
    const requestText =
      'Build a platform where farmers can upload crop images and identify plant diseases using AI.';
    const sourceFp = computeSourceFingerprint(requestText);
    const verificationReport: VerificationAuditReport = {
      runId: 'run-p6',
      sourceFingerprint: sourceFp,
      verifiedAt: '2026-12-28T05:00:00.000Z',
      sources: [],
      evidenceRecords: [],
      requirementAudits: [],
      issues: [],
      summary: {
        totalRequirementsChecked: 1,
        verified: 1,
        partiallyVerified: 0,
        unverified: 0,
        needsReview: 0,
        invalid: 0,
        classificationInconsistencies: 0,
        unsupportedQuotations: 0,
        missingEvidenceReferences: 0,
        invalidSourcePositions: 0,
        duplicateEvidenceCount: 0,
        contradictoryEvidenceCount: 0,
        overallStatus: 'VERIFIED',
      },
      isStale: false,
    };
    const refinementReport: RequirementRefinementReport = {
      runId: 'run-p6',
      sourceFingerprint: sourceFp,
      verificationFingerprint: computeSourceFingerprint(`${sourceFp}:1:1:0`),
      refinedRequirements: [
        {
          id: 'REF-001',
          originalRequirementId: 'REQ-001',
          title: 'Leaf image upload',
          refinedTitle: 'Crop Leaf Image Upload',
          originalDescription: 'Allow farmers to upload crop images for analysis.',
          refinedDescription: 'Allow farmers to upload crop leaf images using a supported file flow.',
          requirementCategory: 'Image Intake',
          requirementType: 'functional',
          additionalDimensions: ['data'],
          originalClassification: 'confirmed',
          refinementStatus: 'refined',
          evidenceStatus: 'VERIFIED',
          qualityAssessment: {
            clarity: { score: 4, explanation: 'Clear action.' },
            completeness: { score: 3, explanation: 'Format limits missing.' },
            consistency: { score: 5, explanation: 'Consistent.' },
            testability: { score: 4, explanation: 'Testable flow.' },
            feasibility: { score: 4, explanation: 'Standard upload.' },
            traceability: { score: 5, explanation: 'Linked to SRC-001.' },
            atomicity: { score: 5, explanation: 'Single behavior.' },
            unambiguity: { score: 4, explanation: 'Clear.' },
          },
          qualityIssues: [{ code: 'INCOMPLETE', message: 'Image formats not specified.' }],
          atomicityStatus: 'atomic',
          parentRequirementId: null,
          duplicateCandidates: ['DUP-001'],
          dependencies: [],
          clarificationNeeded: true,
          clarificationQuestion: 'Which image file formats should be accepted?',
          clarificationWhyItMatters: 'Determines validation rules.',
          implementationImpact: 'Upload component validation.',
          proposedAcceptanceCriteria: [
            {
              id: 'AC-REQ-001-1',
              statement: 'Farmers can select and upload a crop photo.',
              status: 'proposed',
              requiresClientApproval: true,
              basisNote: 'Requires format confirmation.',
            },
          ],
          evidenceIds: ['EVD-001'],
          sourceIds: ['SRC-001'],
          refinementRationale: 'Clarified upload workflow without inventing format limits.',
          requiresClientApproval: true,
        },
      ],
      duplicateCandidates: [
        {
          id: 'DUP-001',
          requirementIdA: 'REQ-001',
          requirementIdB: 'REQ-002',
          overlapExplanation: 'Potential overlap on image intake.',
          scopeComparison: 'REQ-001 is upload; REQ-002 is treatment source.',
          suggestedAction: 'retain_separately',
          detectionMethod: 'ai_semantic',
        },
      ],
      conflicts: [],
      summary: {
        totalAssessed: 1,
        needingRefinement: 1,
        readyForReview: 1,
        potentialDuplicates: 1,
        compoundRequirements: 0,
        requiringClarification: 1,
        withAcceptanceCriteria: 1,
        conflictsDetected: 0,
        qualityAverages: {
          clarity: 4,
          completeness: 3,
          consistency: 5,
          testability: 4,
          feasibility: 4,
          traceability: 5,
        },
      },
      warnings: [],
      meta: {
        analysisMode: 'essential',
        provider: 'mock',
        model: 'gemini-helium',
        promptVersion: '1.0.0',
        refinedAt: '2026-12-28T05:10:00.000Z',
        invalidIdsRemoved: 0,
        deterministicDuplicatesAdded: 0,
      },
      isStale: false,
    };

    const verificationService: EvidenceVerificationClientService = {
      verify: vi.fn().mockResolvedValue(verificationReport),
    };
    const refinementService: RequirementRefinementClientService = {
      refine: vi.fn().mockResolvedValue(refinementReport),
    };
    const prioritisationReport: RequirementPrioritisationReport = {
      runId: 'run-p6',
      sourceFingerprint: sourceFp,
      verificationFingerprint: sourceFp,
      refinementFingerprint: computeSourceFingerprint(
        `${sourceFp}:1:2026-12-28T05:10:00.000Z`,
      ),
      assessments: [
        {
          requirementId: 'REQ-001',
          title: 'Crop Leaf Image Upload',
          businessValue: { score: 5, explanation: 'Core workflow.' },
          userImpact: { score: 5, explanation: 'Primary user need.' },
          risk: { score: 3, explanation: 'Moderate.' },
          urgency: { score: 5, explanation: 'First step.' },
          effort: 'medium',
          effortExplanation: 'Upload UI.',
          priorityScore: 4.6,
          scoreBreakdown: 'Weighted score 4.60/5 (BV: 5, UI: 5, R: 3, U: 5)',
          priority: 'critical',
          priorityRationale: 'Foundational capability.',
          moscow: 'must_have',
          moscowRationale: 'Required for core flow.',
          evidenceConfidence: 'VERIFIED',
          clarificationRequired: false,
          recommendedStage: 'Foundation',
          stageRationale: 'Must precede inference.',
          isBlocked: false,
          isIndependent: true,
        },
        {
          requirementId: 'REQ-002',
          title: 'Treatment recommendation source',
          businessValue: { score: 4, explanation: 'Important.' },
          userImpact: { score: 4, explanation: 'High value.' },
          risk: { score: 5, explanation: 'Safety.' },
          urgency: { score: 3, explanation: 'Follow-up.' },
          effort: 'large',
          effortExplanation: 'Needs source.',
          priorityScore: 4.05,
          scoreBreakdown: 'Weighted score 4.05/5',
          priority: 'high',
          priorityRationale: 'High impact.',
          moscow: 'should_have',
          moscowRationale: 'Needs client review.',
          evidenceConfidence: 'UNVERIFIED',
          clarificationRequired: true,
          recommendedStage: 'Core Functionality',
          stageRationale: 'Depends on upload.',
          isBlocked: false,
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
            explanation: 'Recommendations depend on uploaded images.',
            evidenceBasis: 'Workflow.',
            confidence: 'high',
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
            description: 'Core base.',
            items: [
              {
                requirementId: 'REQ-001',
                title: 'Crop Leaf Image Upload',
                priority: 'critical',
                effort: 'medium',
                stageName: 'Foundation',
                reason: 'First step.',
                prerequisites: [],
                enables: ['REQ-002'],
                isBlocked: false,
                clarificationRequired: false,
              },
            ],
          },
        ],
        orderedRequirementIds: ['REQ-001', 'REQ-002'],
        note: 'Recommended sequence only.',
      },
      blockedRequirements: [],
      independentRequirements: [
        {
          requirementId: 'REQ-001',
          title: 'Crop Leaf Image Upload',
          reason: 'No incoming blockers.',
        },
      ],
      summary: {
        totalRequirements: 2,
        critical: 1,
        high: 1,
        medium: 0,
        low: 0,
        deferred: 0,
        needsReview: 1,
        blocked: 0,
        independent: 1,
        cyclesDetected: 0,
        validationIssues: 0,
      },
      warnings: [],
      meta: {
        analysisMode: 'essential',
        provider: 'mock',
        model: 'gemini-helium',
        promptVersion: '1.0.0',
        generatedAt: '2026-12-28T06:00:00.000Z',
        weightsUsed: { businessValue: 0.35, userImpact: 0.3, risk: 0.2, urgency: 0.15 },
        invalidIdsRemoved: 0,
        duplicatesRemoved: 0,
      },
      isStale: false,
    };
    const prioritisationService: RequirementPrioritisationClientService = {
      prioritise: vi.fn().mockResolvedValue(prioritisationReport),
    };

    const briefReport: StructuredProjectBrief = {
      briefId: 'BRIEF-TEST0001',
      runId: 'run-p8-ui',
      sourceFingerprint: computeSourceFingerprint(requestText),
      contextFingerprint: computeSourceFingerprint(JSON.stringify(SAMPLE_LIVE_CONTEXT.projectContext)),
      discoveryFingerprint: computeSourceFingerprint(JSON.stringify(SAMPLE_DISCOVERY_DATA)),
      verificationFingerprint: computeSourceFingerprint(JSON.stringify(verificationReport)),
      refinementFingerprint: computeSourceFingerprint(JSON.stringify(refinementReport)),
      prioritisationFingerprint: computeSourceFingerprint(JSON.stringify(prioritisationReport)),
      overview: {
        projectName: 'AI-Powered Agricultural Disease Detection Platform',
        projectType: 'AI-powered application',
        domain: 'Agriculture',
        description: 'Platform enabling farmers to upload crop images and detect diseases.',
        primaryObjective: 'Help farmers identify plant diseases using crop images.',
        intendedOutcome: 'Faster disease identification',
        keyStakeholders: ['Agri experts'],
        primaryUsers: ['Farmers'],
      },
      executiveSummary: {
        title: 'Executive Summary — AI-Powered Agricultural Disease Detection Platform',
        narrative: 'Executive summary grounded in verified Phases 3–7 findings.',
        keyCapabilities: ['Crop Leaf Image Upload'],
        importantUnresolvedDecisions: ['Confirm supported image formats'],
        traceability: {
          requirementIds: ['REQ-001', 'REQ-002'],
          evidenceIds: ['EVD-001'],
          sourceIds: ['SRC-001'],
          basis: 'mixed',
        },
      },
      businessObjectives: [
        {
          id: 'OBJ-001',
          title: 'Accelerate disease detection',
          description: 'Enable image-based checks for farmers.',
          businessValue: 'Reduces diagnosis delay.',
          relatedRequirementIds: ['REQ-001'],
          evidenceBasis: 'explicit',
          reviewStatus: 'confirmed',
        },
      ],
      scope: {
        inScope: [{ text: 'Crop Leaf Image Upload', requirementIds: ['REQ-001'] }],
        outOfScope: [],
        notYetDecided: [{ text: 'Treatment recommendation source (missing)', requirementIds: ['REQ-002'] }],
      },
      functionalRequirements: [
        {
          requirementId: 'REQ-001',
          title: 'Crop Leaf Image Upload',
          description: 'Farmers can upload crop leaf images for disease identification.',
          category: 'Core',
          priority: 'critical',
          moscow: 'must_have',
          evidenceClassification: 'confirmed',
          verificationStatus: 'VERIFIED',
          approvalStatus: 'approved',
          dependencies: [],
          acceptanceCriteria: [
            {
              statement: 'Uploaded image passes format validation.',
              status: 'proposed',
              requiresClientApproval: true,
            },
          ],
          evidenceIds: ['EVD-001'],
          sourceIds: ['SRC-001'],
        },
      ],
      nonFunctionalRequirements: [],
      usersAndStakeholders: [
        {
          name: 'Farmers',
          roleType: 'primary_user',
          responsibilities: 'Uploads crop images.',
          basis: 'explicit',
          evidence: 'farmers',
        },
      ],
      userWorkflows: [],
      technicalConsiderations: [
        {
          area: 'Technology Stack',
          value: 'Undecided — not specified in original client request.',
          status: 'undecided',
          basisNote: 'Requires confirmation.',
        },
      ],
      dependenciesAndConstraints: {
        dependencies: [],
        constraints: [],
        note: 'Verified dependencies only.',
      },
      implementationPlan: {
        stages: [
          {
            order: 1,
            stageName: 'Foundation',
            objective: 'Deliver core upload workflow.',
            requirementIds: ['REQ-001'],
            prerequisites: [],
            blockers: [],
            clarificationsRequired: [],
          },
        ],
        note: 'No invented dates or effort estimates.',
      },
      assumptionsAndDecisions: {
        confirmedInformation: ['REQ-001: Crop Leaf Image Upload'],
        inferredAssumptions: [],
        unresolvedDecisions: ['REQ-002: Treatment recommendation source (missing)'],
        recommendations: ['Confirm image format limits with client.'],
      },
      risksAndMitigations: [
        {
          id: 'RSK-001',
          title: 'Image quality variance',
          description: 'Field photos may be blurry or poorly lit.',
          severity: 'medium',
          mitigationSuggestion: 'Display photo guidance before upload.',
          relatedRequirementIds: ['REQ-001'],
          evidenceBasis: 'inferred',
          reviewStatus: 'needs_review',
        },
      ],
      acceptanceCriteria: [
        {
          id: 'AC-001',
          requirementId: 'REQ-001',
          description: 'Uploaded image passes format validation.',
          status: 'proposed',
          requiresClientApproval: true,
          basisNote: 'Proposed for review.',
        },
      ],
      summary: {
        sectionCount: 14,
        totalRequirements: 2,
        criticalAndHighCount: 1,
        unresolvedDecisionsCount: 1,
        itemsRequiringApproval: 1,
      },
      warnings: [],
      meta: {
        analysisMode: 'essential',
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

    const briefSpy = vi.fn().mockResolvedValue(briefReport);
    const briefService: ProjectBriefClientService = {
      generate: briefSpy,
    };

    render(
      <App
        understandingService={makeLiveService()}
        discoveryService={makeDiscoveryService()}
        verificationService={verificationService}
        refinementService={refinementService}
        prioritisationService={prioritisationService}
        briefService={briefService}
      />,
    );

    await user.type(screen.getByLabelText(/client project request/i), requestText);
    await user.click(screen.getByRole('button', { name: /analyse request/i }));
    await screen.findByRole('heading', {
      name: 'AI-Powered Agricultural Disease Detection Platform',
    });
    await user.click(screen.getByRole('button', { name: /^run deep analysis$/i }));
    await screen.findByRole('heading', { name: 'Leaf image upload' });
    await user.click(screen.getByRole('button', { name: /^verify evidence$/i }));
    await screen.findByText(/original client request \(src-001\)/i);

    await user.click(screen.getByRole('button', { name: /^run refinement$/i }));
    const refinementSection = await screen.findByRole('region', {
      name: /requirement classification & refinement/i,
    });
    expect(within(refinementSection).getByText('Crop Leaf Image Upload')).toBeVisible();

    // Expand requirement, verify proposed criterion label, edit wording, and approve.
    await within(refinementSection)
      .getByRole('button', { name: /REQ-001.*Crop Leaf Image Upload/i })
      .click();
    expect(
      within(refinementSection).getByText('Proposed – Requires Client Approval'),
    ).toBeVisible();

    await user.click(within(refinementSection).getByRole('button', { name: /edit wording/i }));
    const editBox = within(refinementSection).getByLabelText(
      /edit refined wording for REQ-001/i,
    );
    await user.clear(editBox);
    await user.type(editBox, 'Farmers can upload JPEG or PNG photos after client approval.');
    await user.click(within(refinementSection).getByRole('button', { name: /save edit/i }));

    expect(
      within(refinementSection).getByText(
        'Farmers can upload JPEG or PNG photos after client approval.',
      ),
    ).toBeVisible();
    // Original AI suggestion remains preserved underneath user edit!
    expect(
      within(refinementSection).getByText(/ai suggestion preserved:/i),
    ).toBeVisible();

    await user.click(within(refinementSection).getByRole('button', { name: /^approved$/i }));
    await user.click(within(refinementSection).getByRole('button', { name: /keep separate/i }));
    expect(
      within(refinementSection).getByText(/decision: keep separate/i),
    ).toBeVisible();

    // Test 6: Quality score explanations are visibly rendered (not tooltip-only).
    expect(within(refinementSection).getByText('Clear action.')).toBeVisible();
    expect(within(refinementSection).getByText('Format limits missing.')).toBeVisible();

    // Test 8: Re-running refinement must NOT overwrite user edits or approvals.
    await user.click(
      within(refinementSection).getByRole('button', { name: /re-run refinement/i }),
    );
    expect(
      await within(refinementSection).findByText(
        'Farmers can upload JPEG or PNG photos after client approval.',
      ),
    ).toBeVisible();
    expect(within(refinementSection).getAllByText('Approved').length).toBeGreaterThanOrEqual(2);

    // Phase 7: Run Prioritisation, inspect roadmap, override priority, what-if postpone, accept dependency.
    await user.click(screen.getByRole('button', { name: /^run prioritisation$/i }));
    const p7Section = await screen.findByRole('region', {
      name: /prioritisation & dependency analysis/i,
    });
    expect(within(p7Section).getByText('Stage 1: Foundation')).toBeVisible();

    await user.selectOptions(
      within(p7Section).getByLabelText(/override priority for REQ-001/i),
      'high',
    );
    expect(within(p7Section).getByText(/ai recommended/i)).toBeVisible();

    const postponeButtons = within(p7Section).getAllByRole('button', {
      name: /what-if: postpone/i,
    });
    await user.click(postponeButtons[0]!);
    expect(within(p7Section).getByText(/what-if scenario impact/i)).toBeVisible();
    expect(within(p7Section).getByText(/newly blocked dependents:/i)).toBeVisible();

    await user.click(within(p7Section).getByRole('button', { name: /reset scenario/i }));
    expect(within(p7Section).queryByText(/what-if scenario impact/i)).not.toBeInTheDocument();

    // Phase 8: Navigate to Project Brief, generate brief, edit section, remove/restore section,
    // regenerate preserving edits without silently staying approved.
    const nav = screen.getByRole('navigation', { name: /workspace sections/i });
    await user.click(within(nav).getByRole('button', { name: 'Project Brief' }));

    const generateButtons = screen.getAllByRole('button', { name: /^generate project brief$/i });
    await user.click(generateButtons[0]!);
    expect(
      await screen.findByText('Executive summary grounded in verified Phases 3–7 findings.'),
    ).toBeVisible();
    expect(screen.getByText('BRIEF-TEST0001')).toBeVisible();
    expect(screen.getByText('14')).toBeVisible();
    expect(screen.getByText(/undecided — not specified/i)).toBeVisible();

    // Edit Executive Summary section
    await user.click(screen.getByRole('button', { name: /edit 2\. executive summary/i }));
    const customSummaryBox = screen.getByLabelText(/custom override content/i);
    await user.type(customSummaryBox, 'Custom client-reviewed summary narrative.');
    await user.click(screen.getByRole('button', { name: /save edit/i }));
    expect(screen.getByText('Custom client-reviewed summary narrative.')).toBeVisible();

    // Approve, then regenerate — edits survive AND status reverts to Needs Review (never silently stays Approved)
    await user.selectOptions(screen.getByLabelText(/brief approval status/i), 'approved');
    expect(screen.getByLabelText(/brief approval status/i)).toHaveValue('approved');
    await user.click(screen.getByRole('button', { name: /regenerate brief/i }));
    await waitFor(() => expect(briefSpy).toHaveBeenCalledTimes(2));
    expect(screen.getByText('Custom client-reviewed summary narrative.')).toBeVisible();
    expect(screen.getByLabelText(/brief approval status/i)).toHaveValue('needs_review');

    // Remove and restore a non-essential section
    await user.click(screen.getByRole('button', { name: /remove 7\. users & stakeholders/i }));
    expect(screen.getByText(/removed section: 7\. users & stakeholders/i)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /restore section/i }));
    expect(screen.getByText('7. Users & Stakeholders')).toBeVisible();
    expect(screen.getAllByText('Farmers').length).toBeGreaterThanOrEqual(2);

    // Restore AI content clears custom override
    await user.click(
      screen.getByRole('button', { name: /restore ai content for 2\. executive summary/i }),
    );
    expect(
      screen.getByText('Executive summary grounded in verified Phases 3–7 findings.'),
    ).toBeVisible();
  }, 15_000);

  it('shows Phase 8 prerequisite prompt before Phases 4–7 are completed', async () => {
    const user = userEvent.setup();
    render(<App understandingService={makeLiveService()} />);

    await user.type(
      screen.getByLabelText(/client project request/i),
      'Build a platform where farmers can upload crop images and identify plant diseases using AI.',
    );
    await user.click(screen.getByRole('button', { name: /analyse request/i }));
    await screen.findByRole('heading', {
      name: 'AI-Powered Agricultural Disease Detection Platform',
    });

    const nav = screen.getByRole('navigation', { name: /workspace sections/i });
    await user.click(within(nav).getByRole('button', { name: 'Project Brief' }));

    expect(screen.getByText(/complete analysis stages first/i)).toBeVisible();
    expect(screen.getByText(/phase 4 — dynamic requirement discovery/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /generate project brief/i })).toBeDisabled();
  });

  it('shows API error message when project understanding fails', async () => {
    const user = userEvent.setup();
    const failing = makeLiveService(() =>
      Promise.reject(new Error('AI analysis service is not configured.')),
    );

    render(<App understandingService={failing} />);
    await user.type(
      screen.getByLabelText(/client project request/i),
      'Build a platform where farmers can upload crop images and identify plant diseases using AI.',
    );
    await user.click(screen.getByRole('button', { name: /analyse request/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'AI analysis service is not configured.',
    );
  });
});

describe('BriefReady Phase 2 demo preview & corrected acceptance criteria', () => {
  const writeTextMock = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: 'BriefReady API is running',
          data: { status: 'healthy', service: 'briefready-api' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps demo preview workflow intact with corrected Portfolio DoD labels', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeTextMock);
    render(
      <App
        understandingService={makeLiveService()}
        analysisService={createMockAnalysisService({ delayMs: 0 })}
      />,
    );

    await user.click(screen.getByRole('button', { name: /portfolio website/i }));
    await user.click(screen.getByRole('button', { name: /preview phase 2 demo/i }));

    expect(
      await screen.findByRole('heading', { name: 'Independent Architect Portfolio' }),
    ).toBeVisible();

    const nav = screen.getByRole('navigation', { name: /workspace sections/i });
    await user.click(within(nav).getByRole('button', { name: 'Definition of Done' }));

    // Verify misleading Phase 2 "Confirmed by request" badge labels were corrected
    // (the string only remains inside the manual criterion <select> dropdown option)
    const confirmedBadges = screen
      .queryAllByText('Confirmed by request')
      .filter((el) => el.tagName !== 'OPTION');
    expect(confirmedBadges).toHaveLength(0);
    expect(screen.getAllByText('To be confirmed').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Suggested criterion').length).toBeGreaterThanOrEqual(1);
  });

  it('supports demo brief editing, deliverables, questions, and copy actions', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeTextMock);
    render(
      <App
        understandingService={makeLiveService()}
        analysisService={createMockAnalysisService({ delayMs: 0 })}
      />,
    );

    await user.click(screen.getByRole('button', { name: /e-commerce platform/i }));
    await user.click(screen.getByRole('button', { name: /preview phase 2 demo/i }));
    await screen.findByRole('heading', { name: 'E-Commerce Storefront' });

    const nav = screen.getByRole('navigation', { name: /workspace sections/i });

    await user.click(within(nav).getByRole('button', { name: 'Project Brief' }));
    await user.click(screen.getByRole('button', { name: 'Edit Budget' }));
    const budgetBox = screen.getByLabelText('Budget content');
    await user.clear(budgetBox);
    await user.type(budgetBox, 'Target budget: $2,500 fixed.');
    await user.click(screen.getByRole('button', { name: /save locally/i }));
    await user.click(screen.getByRole('button', { name: /copy entire brief/i }));
    await waitFor(() => expect(writeTextMock).toHaveBeenCalled());
    expect(writeTextMock.mock.calls.at(-1)?.[0]).toContain('Target budget: $2,500 fixed.');

    await user.click(within(nav).getByRole('button', { name: 'Deliverables' }));
    await user.click(screen.getByRole('checkbox', { name: /product listings interface/i }));
    expect(screen.getByText(/1 of 4 complete/i)).toBeInTheDocument();
  });
});
