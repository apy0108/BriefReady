// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type { ProjectUnderstandingData, RequirementDiscoveryData } from '@briefready/shared-types';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { createMockAnalysisService } from '@/services/mock-analysis-service';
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
    },
  ],
  discoverySummary: {
    totalRequirements: 2,
    confirmed: 1,
    unclear: 0,
    missing: 1,
  },
  importantDecisions: ['Confirm crop species and agronomist review process.'],
  dependencyInsights: [
    {
      fromId: 'REQ-002',
      toId: 'REQ-001',
      relationship: 'Advice validation depends on captured crop images.',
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
    expect(discoverSpy).toHaveBeenCalledTimes(1);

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
