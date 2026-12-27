// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { createMockAnalysisService } from '@/services/mock-analysis-service';

describe('BriefReady Phase 2 frontend workflow', () => {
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
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('validates empty request input and displays an inline error', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeTextMock);
    render(<App analysisService={createMockAnalysisService({ delayMs: 0 })} />);

    await user.click(screen.getByRole('button', { name: /analyse request/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /please paste a client project request/i,
    );
  });

  it('shows recoverable error state when analysis service fails', async () => {
    const user = userEvent.setup();
    const failing = createMockAnalysisService({
      delayMs: 0,
      shouldFail: true,
      failureMessage: 'Demo analysis unavailable',
    });

    render(<App analysisService={failing} />);
    await user.click(screen.getByRole('button', { name: /e-commerce platform/i }));
    await user.click(screen.getByRole('button', { name: /analyse request/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Demo analysis unavailable');
  });

  it('shows helpful empty states when navigating before analysis', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeTextMock);
    render(<App analysisService={createMockAnalysisService({ delayMs: 0 })} />);

    const nav = screen.getByRole('navigation', { name: /workspace sections/i });
    await user.click(within(nav).getByRole('button', { name: 'Project Brief' }));

    expect(screen.getByText('No project brief yet')).toBeInTheDocument();
  });

  it('supports mode selection, evidence highlighting, filtering, and expandable details', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeTextMock);
    render(<App analysisService={createMockAnalysisService({ delayMs: 0 })} />);

    await user.click(screen.getByRole('button', { name: /e-commerce platform/i }));
    await user.click(screen.getByRole('radio', { name: /deep analysis/i }));
    await user.click(screen.getByRole('button', { name: /analyse request/i }));

    expect(await screen.findByRole('heading', { name: 'E-Commerce Storefront' })).toBeVisible();
    expect(screen.getAllByText('Deep Analysis').length).toBeGreaterThanOrEqual(1);

    // Original request renders verified highlights verbatim
    const requestViewer = screen.getByTestId('original-request-text');
    expect(within(requestViewer).getByText('product listings')).toBeInTheDocument();
    expect(within(requestViewer).getByText('modern design')).toBeInTheDocument();
    expect(within(requestViewer).getByText('within two weeks')).toBeInTheDocument();

    // Filter to Confirmed
    const tablist = screen.getByRole('tablist', { name: /filter requirements by status/i });
    await user.click(within(tablist).getByRole('tab', { name: /confirmed/i }));
    expect(screen.getByText('Product listings')).toBeInTheDocument();
    expect(screen.queryByText('Design direction')).not.toBeInTheDocument();

    // Expand requirement detail inside Requirement Analysis region (not the source highlight mark)
    const reqRegion = screen.getByRole('region', { name: /requirement analysis/i });
    await user.click(within(reqRegion).getByRole('button', { name: /product listings/i }));
    expect(screen.getByText('Source Evidence')).toBeInTheDocument();
    expect(screen.getByText('Explicitly requested')).toBeInTheDocument();

    // Filter to Missing shows Deep Analysis AI recommendations
    await user.click(within(tablist).getByRole('tab', { name: /missing/i }));
    expect(screen.getByText('Checkout security and PCI scope')).toBeInTheDocument();
  });

  it('renders distinct content dynamically for Portfolio and AI Agricultural App examples', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeTextMock);
    render(<App analysisService={createMockAnalysisService({ delayMs: 0 })} />);

    // Load Portfolio example
    await user.click(screen.getByRole('button', { name: /portfolio website/i }));
    await user.click(screen.getByRole('button', { name: /analyse request/i }));
    expect(
      await screen.findByRole('heading', { name: 'Independent Architect Portfolio' }),
    ).toBeVisible();
    expect(screen.getByText('Project gallery')).toBeInTheDocument();

    // Switch back and load AI Agricultural example
    const nav = screen.getByRole('navigation', { name: /workspace sections/i });
    await user.click(within(nav).getByRole('button', { name: 'Analyze Request' }));
    await user.click(screen.getByRole('button', { name: /ai agricultural app/i }));
    await user.click(screen.getByRole('button', { name: /analyse request/i }));
    expect(
      await screen.findByRole('heading', { name: 'AI Crop-Disease Advisory App' }),
    ).toBeVisible();
    expect(screen.getByText('Leaf photo disease detection')).toBeInTheDocument();
  });

  it('supports brief editing, deliverables checklist, questions editing, DoD, and copy actions', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeTextMock);
    render(<App analysisService={createMockAnalysisService({ delayMs: 0 })} />);

    await user.click(screen.getByRole('button', { name: /e-commerce platform/i }));
    await user.click(screen.getByRole('button', { name: /analyse request/i }));
    await screen.findByRole('heading', { name: 'E-Commerce Storefront' });

    const nav = screen.getByRole('navigation', { name: /workspace sections/i });

    // Project Brief: edit section + save locally + copy full brief
    await user.click(within(nav).getByRole('button', { name: 'Project Brief' }));
    await user.click(screen.getByRole('button', { name: 'Edit Budget' }));
    const budgetBox = screen.getByLabelText('Budget content');
    await user.clear(budgetBox);
    await user.type(budgetBox, 'Target budget: $2,500 fixed.');
    await user.click(screen.getByRole('button', { name: /save locally/i }));
    expect(screen.getByText('Target budget: $2,500 fixed.')).toBeInTheDocument();
    expect(screen.getByText('Edited')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /copy entire brief/i }));
    await waitFor(() => expect(writeTextMock).toHaveBeenCalled());
    expect(writeTextMock.mock.calls.at(-1)?.[0]).toContain('Target budget: $2,500 fixed.');

    // Deliverables Checklist: toggle item + add manual deliverable + copy
    await user.click(within(nav).getByRole('button', { name: 'Deliverables' }));
    await user.click(screen.getByRole('checkbox', { name: /product listings interface/i }));
    expect(screen.getByText(/1 of 4 complete/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/deliverable title/i), 'Deployment handoff notes');
    await user.click(screen.getByRole('button', { name: /add deliverable/i }));
    expect(screen.getByText('Deployment handoff notes')).toBeInTheDocument();
    expect(screen.getByText(/1 of 5 complete/i)).toBeInTheDocument();

    // Client Questions: add new question + copy all
    await user.click(within(nav).getByRole('button', { name: 'Client Questions' }));
    await user.type(screen.getByLabelText(/^question$/i), 'Who owns the domain DNS?');
    await user.click(screen.getByRole('button', { name: /add question/i }));
    expect(screen.getByText('Who owns the domain DNS?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /copy all questions/i }));
    await waitFor(() =>
      expect(writeTextMock.mock.calls.at(-1)?.[0]).toContain('Who owns the domain DNS?'),
    );

    // Definition of Done: toggle criterion
    await user.click(within(nav).getByRole('button', { name: 'Definition of Done' }));
    const firstDodCheckbox = screen.getAllByRole('checkbox')[0]!;
    await user.click(firstDodCheckbox);
    expect(firstDodCheckbox).toBeChecked();
  });
});
