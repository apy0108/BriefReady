// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type {
  DeliverableReviewState,
  DoDReviewState,
  ProjectDeliveryReport,
  QuestionReviewState,
} from '@briefready/shared-types';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProjectDeliveryPanel } from './ProjectDeliveryPanel';

function makeReport(overrides?: Partial<ProjectDeliveryReport>): ProjectDeliveryReport {
  return {
    deliveryId: 'DLV-TEST0001',
    runId: 'run-p9-ui',
    sourceFingerprint: 'fp-1',
    contextFingerprint: 'fp-2',
    discoveryFingerprint: 'fp-3',
    verificationFingerprint: 'fp-4',
    refinementFingerprint: 'fp-5',
    prioritisationFingerprint: 'fp-6',
    briefFingerprint: 'fp-7',
    deliverables: [
      {
        deliverableId: 'DEL-001',
        parentDeliverableId: null,
        title: 'Product Browsing Interface',
        description: 'Customers view available products.',
        category: 'Web Application',
        classification: 'established',
        relatedRequirementIds: ['REQ-001'],
        relatedAcceptanceCriteriaIds: ['AC-001-01'],
        evidenceIds: ['EVD-001'],
        priority: 'critical',
        deliveryStatus: 'not_started',
        evidenceStatus: 'VERIFIED',
        approvalStatus: 'pending_review',
        dependencies: [],
        dependencyOrigin: [],
        assumptions: [],
        exclusions: [],
        completionConditions: [
          {
            id: 'DEL-001-CC-01',
            statement: 'Products are displayed.',
            status: 'established',
            requiresClientApproval: false,
          },
        ],
        clientApprovalRequired: false,
        rationale: 'Confirmed requirement.',
      },
      {
        deliverableId: 'DEL-002',
        parentDeliverableId: 'DEL-001',
        title: 'Checkout Flow',
        description: 'Cart and checkout workflow.',
        category: 'Web Application',
        classification: 'proposed',
        relatedRequirementIds: ['REQ-002'],
        relatedAcceptanceCriteriaIds: [],
        evidenceIds: [],
        priority: 'high',
        deliveryStatus: 'not_started',
        evidenceStatus: 'PARTIALLY_VERIFIED',
        approvalStatus: 'pending_review',
        dependencies: ['DEL-001'],
        dependencyOrigin: [{ targetDeliverableId: 'DEL-001', origin: 'suggested' }],
        assumptions: [],
        exclusions: [],
        completionConditions: [],
        clientApprovalRequired: true,
        rationale: 'Depends on DEL-001.',
      },
    ],
    duplicateDeliverables: [],
    questions: [
      {
        questionId: 'Q-001',
        questionTitle: 'Payment gateway choice',
        questionText: 'Which payment gateway should be integrated?',
        category: 'Data and Integrations',
        relatedRequirementIds: ['REQ-002'],
        relatedDeliverableIds: ['DEL-002'],
        originatingIssueIds: ['MISS-001'],
        priority: 'critical',
        urgency: 'critical',
        blocksImplementation: true,
        blockedRequirementIds: ['REQ-002'],
        impactIfUnanswered: 'Blocks checkout.',
        suggestedAnswerOptions: ['Stripe', 'Razorpay'],
        rationale: 'Needed for payment.',
        recommendedDecisionDeadline: null,
        responseStatus: 'unanswered',
        clientAnswer: null,
        answerDate: null,
        supportingNotes: null,
        approvalStatus: 'pending_review',
      },
    ],
    duplicateQuestions: [
      {
        id: 'DUP-Q-001',
        questionIdA: 'Q-001',
        questionIdB: 'Q-002',
        similarityScore: 0.72,
        explanation: 'Q-001 and Q-002 may ask about the same decision.',
        suggestedAction: 'consolidate',
      },
    ],
    definitionOfDone: [
      {
        dodItemId: 'DOD-001',
        title: 'Product browsing tested',
        description: 'Verify catalog items display properly.',
        level: 'requirement',
        relatedRequirementIds: ['REQ-001'],
        relatedDeliverableIds: ['DEL-001'],
        relatedAcceptanceCriteriaIds: ['AC-001-01'],
        prerequisiteRequirementIds: [],
        prerequisiteDeliverableIds: [],
        category: 'Quality',
        verificationMethod: 'Functional Testing',
        evidenceRequired: 'Test pass record.',
        priority: 'critical',
        status: 'not_started',
        approvalStatus: 'pending_review',
        requiresClientApproval: false,
        rationale: 'Validates REQ-001.',
      },
      {
        dodItemId: 'DOD-002',
        title: 'Checkout deliverable verified',
        description: 'Verify checkout works after catalog is done.',
        level: 'deliverable',
        relatedRequirementIds: ['REQ-002'],
        relatedDeliverableIds: ['DEL-002'],
        relatedAcceptanceCriteriaIds: [],
        prerequisiteRequirementIds: ['REQ-001'],
        prerequisiteDeliverableIds: ['DEL-001'],
        category: 'Delivery',
        verificationMethod: 'Integration Testing',
        evidenceRequired: 'Walkthrough.',
        priority: 'high',
        status: 'not_started',
        approvalStatus: 'pending_review',
        requiresClientApproval: false,
        rationale: 'Depends on DEL-001.',
      },
    ],
    traceability: [
      {
        requirementId: 'REQ-001',
        requirementTitle: 'Product Browsing',
        priority: 'critical',
        evidenceIds: ['EVD-001'],
        acceptanceCriteriaIds: ['AC-001-01'],
        deliverableIds: ['DEL-001'],
        questionIds: [],
        dodItemIds: ['DOD-001'],
      },
    ],
    summary: {
      totalDeliverables: 2,
      establishedDeliverables: 1,
      proposedDeliverables: 1,
      unresolvedDeliverables: 0,
      outOfScopeDeliverables: 0,
      totalQuestions: 1,
      criticalQuestions: 1,
      highQuestions: 0,
      blockingQuestions: 1,
      duplicateQuestionPairs: 1,
      totalDoDItems: 2,
      requirementLevelDoD: 1,
      deliverableLevelDoD: 1,
      projectLevelDoD: 0,
    },
    warnings: [],
    meta: {
      analysisMode: 'deep',
      provider: 'mock',
      model: 'gemini-helium',
      promptVersion: '1.0.0',
      generatedAt: '2026-12-28T06:20:00.000Z',
      invalidReferencesRemoved: 0,
      duplicatesFlagged: 1,
    },
    isStale: false,
    staleReasons: [],
    affectedGroups: [],
    ...overrides,
  };
}

function StatefulWrapper({ report }: { report: ProjectDeliveryReport }) {
  const [delReviews, setDelReviews] = useState<Record<string, DeliverableReviewState>>({});
  const [qReviews, setQReviews] = useState<Record<string, QuestionReviewState>>({});
  const [dodReviews, setDodReviews] = useState<Record<string, DoDReviewState>>({});

  return (
    <ProjectDeliveryPanel
      report={report}
      isGenerating={false}
      error={null}
      deliverableReviews={delReviews}
      questionReviews={qReviews}
      dodReviews={dodReviews}
      onGenerate={vi.fn()}
      onUpdateDeliverableReview={(id, patch) =>
        setDelReviews((cur) => ({
          ...cur,
          [id]: { ...cur[id], ...patch, updatedAt: new Date().toISOString() },
        }))
      }
      onUpdateQuestionReview={(id, patch) =>
        setQReviews((cur) => ({
          ...cur,
          [id]: { ...cur[id], ...patch, updatedAt: new Date().toISOString() },
        }))
      }
      onUpdateDoDReview={(id, patch) =>
        setDodReviews((cur) => ({
          ...cur,
          [id]: { ...cur[id], ...patch, updatedAt: new Date().toISOString() },
        }))
      }
    />
  );
}

describe('ProjectDeliveryPanel (Phase 9 Group E)', () => {
  afterEach(() => cleanup());

  it('supports deliverable approval, out-of-scope rationale, question answering, DoD waiver rationale, dependency guard, and traceability explorer', async () => {
    const user = userEvent.setup();
    render(<StatefulWrapper report={makeReport()} />);

    // Deliverables tab: expand DEL-001, approve, and mark completed
    await user.click(screen.getByRole('button', { name: /DEL-001.*Product Browsing Interface/i }));
    await user.click(screen.getByRole('button', { name: /^approve$/i }));
    expect(screen.getByText(/approval: approved/i)).toBeVisible();

    // Mark DEL-002 out of scope requires rationale
    await user.click(screen.getByRole('button', { name: /DEL-002.*Checkout Flow/i }));
    const oosButtons = screen.getAllByRole('button', { name: /mark out of scope/i });
    await user.click(oosButtons[1]!);
    const confirmOos = screen.getByRole('button', { name: /confirm out of scope/i });
    expect(confirmOos).toBeDisabled();
    await user.type(
      screen.getByLabelText(/explicit rationale required to mark out of scope/i),
      'Client deferred checkout to Phase 2.',
    );
    await user.click(confirmOos);
    expect(screen.getByText(/approval: out of scope/i)).toBeVisible();

    // Questions tab: duplicate warning, search, answer recording keeping approval separate
    await user.click(screen.getByRole('tab', { name: /client questions/i }));
    expect(screen.getByText(/potential duplicate questions detected/i)).toBeVisible();
    await user.type(screen.getByLabelText(/client answer for Q-001/i), 'Use Stripe.');
    await user.click(screen.getByRole('button', { name: /record answer/i }));
    const answeredBadges = screen.getAllByText('Answered').filter((el) => el.tagName === 'SPAN');
    expect(answeredBadges.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByLabelText(/approval status for Q-001/i)).toHaveValue('pending_review');

    // DoD tab: dependency guard blocks completing DOD-002 while DEL-001 is incomplete
    await user.click(screen.getByRole('tab', { name: /definition of done/i }));
    await user.selectOptions(screen.getByLabelText(/completion status for DOD-002/i), 'completed');
    expect(screen.getByRole('alert')).toHaveTextContent(/cannot mark DOD-002 completed/i);

    // Waiver requires explicit rationale
    await user.selectOptions(screen.getByLabelText(/completion status for DOD-001/i), 'waived');
    const confirmWaiver = screen.getByRole('button', { name: /confirm waiver/i });
    expect(confirmWaiver).toBeDisabled();
    await user.type(
      screen.getByLabelText(/rationale required to waive this dod item/i),
      'Client waived formal regression suite for MVP.',
    );
    await user.click(confirmWaiver);
    expect(screen.getByText(/client waived formal regression suite for mvp/i)).toBeVisible();

    // Traceability explorer tab
    await user.click(screen.getByRole('tab', { name: /traceability explorer/i }));
    expect(screen.getByText('AC-001-01')).toBeVisible();
    expect(screen.getByText('DEL-001')).toBeVisible();
    expect(screen.getByText('DOD-001')).toBeVisible();
  });

  it('shows stale warning banner, loading disabled button, and API error alert', () => {
    render(
      <ProjectDeliveryPanel
        report={makeReport({
          isStale: true,
          staleReasons: ['Phase 8 project brief changed.'],
          affectedGroups: ['deliverables', 'questions', 'dod'],
        })}
        isGenerating
        error="Gemini rate limit exceeded."
        deliverableReviews={{}}
        questionReviews={{}}
        dodReviews={{}}
        onGenerate={vi.fn()}
        onUpdateDeliverableReview={vi.fn()}
        onUpdateQuestionReview={vi.fn()}
        onUpdateDoDReview={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /generating delivery plan/i })).toBeDisabled();
    expect(screen.getByText(/delivery plan is stale/i)).toBeVisible();
    expect(screen.getByText(/phase 8 project brief changed/i)).toBeVisible();
    expect(screen.getByText(/gemini rate limit exceeded/i)).toBeVisible();
  });
});
