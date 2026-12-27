import type { AnalysisMode, ProjectAnalysis, SampleProjectPrompt } from '@/types/domain';
import { AGRI_AI_REQUEST, buildAgriAiMock } from './agri-ai.mock';
import { buildEcommerceMock, ECOMMERCE_REQUEST } from './ecommerce.mock';
import { buildPortfolioMock, PORTFOLIO_REQUEST } from './portfolio.mock';

export const SAMPLE_PROJECT_PROMPTS: SampleProjectPrompt[] = [
  {
    id: 'ecommerce',
    label: 'E-commerce Platform',
    category: 'Retail / Storefront',
    requestText: ECOMMERCE_REQUEST,
  },
  {
    id: 'portfolio',
    label: 'Portfolio Website',
    category: 'Architecture / Creative',
    requestText: PORTFOLIO_REQUEST,
  },
  {
    id: 'agri-ai',
    label: 'AI Agricultural App',
    category: 'AgriTech / Mobile AI',
    requestText: AGRI_AI_REQUEST,
  },
];

export function buildCustomFallbackMock(rawRequest: string, mode: AnalysisMode): ProjectAnalysis {
  const modeNote =
    mode === 'deep'
      ? 'Deep Analysis demo mode active: technical recommendations are placeholders until Phase 3+ backend integration.'
      : 'Essential Analysis demo mode active: core scoping placeholders are shown until Phase 3+ backend integration.';

  return {
    projectId: `demo-custom-${mode}`,
    originalRequest: rawRequest,
    analysisMode: mode,
    projectContext: {
      title: 'Custom Project Request (Demo Mode)',
      projectType: 'To be determined (mock mode)',
      businessDomain: 'To be determined (mock mode)',
      objective:
        'Live natural-language understanding is scheduled for Phases 3–4. Review this demo workspace structure or load one of the 3 curated fixtures to preview evidence highlighting.',
    },
    requirements: [
      {
        id: 'DEMO-REQ-001',
        title: 'Scope boundaries and objectives',
        description: 'Confirm core features, target users, and explicit out-of-scope items.',
        category: 'Project Scope',
        status: 'MISSING',
        origin: 'ai_gap_prompt',
        evidence: [],
        explanation:
          'Phase 2 mock mode does not run live extraction on custom text and never fabricates source quotations.',
        priority: 'HIGH',
        dependencies: [],
      },
      {
        id: 'DEMO-REQ-002',
        title: 'Timeline, budget, and responsibilities',
        description:
          'Clarify delivery dates, budget range, content ownership, and approval owners.',
        category: 'Commercial & Planning',
        status: 'MISSING',
        origin: 'ai_gap_prompt',
        evidence: [],
        explanation:
          'Essential pre-development decisions to align with the client before starting work.',
        priority: 'HIGH',
        dependencies: ['DEMO-REQ-001'],
      },
      ...(mode === 'deep'
        ? [
            {
              id: 'DEMO-REQ-003',
              title: 'Security, integrations, and operational needs',
              description:
                'Confirm authentication, third-party APIs, hosting, and maintenance responsibilities.',
              category: 'Technical Considerations',
              status: 'MISSING' as const,
              origin: 'ai_recommendation' as const,
              evidence: [],
              explanation:
                'AI Recommendation placeholder (confirm with team/client): Deep Analysis evaluates these dynamically in Phase 6.',
              priority: 'MEDIUM' as const,
              dependencies: ['DEMO-REQ-001'],
            },
          ]
        : []),
    ],
    insights: [
      {
        id: 'DEMO-INS-1',
        kind: 'missing',
        summary: 'No automated quotes were fabricated for custom text during Phase 2 demo mode.',
      },
      {
        id: 'DEMO-INS-2',
        kind: 'priority',
        summary: modeNote,
      },
    ],
    brief: {
      overview: {
        key: 'overview',
        heading: 'Project Overview',
        content:
          'To be confirmed — connect the Phase 3+ backend engine to populate automatically from your request.',
        epistemicLabel: 'to_be_confirmed',
      },
      objectives: {
        key: 'objectives',
        heading: 'Objectives',
        content: 'To be confirmed.',
        epistemicLabel: 'to_be_confirmed',
      },
      confirmedRequirements: {
        key: 'confirmedRequirements',
        heading: 'Confirmed Requirements',
        content:
          'None extracted in Phase 2 demo mode for custom text. Edit manually or try a sample fixture.',
        epistemicLabel: 'to_be_confirmed',
      },
      features: {
        key: 'features',
        heading: 'Features and Functionality',
        content: 'To be confirmed.',
        epistemicLabel: 'to_be_confirmed',
      },
      deliverables: {
        key: 'deliverables',
        heading: 'Deliverables',
        content: 'To be confirmed.',
        epistemicLabel: 'to_be_confirmed',
      },
      timeline: {
        key: 'timeline',
        heading: 'Timeline',
        content: 'To be confirmed.',
        epistemicLabel: 'to_be_confirmed',
      },
      budget: {
        key: 'budget',
        heading: 'Budget',
        content: 'To be confirmed.',
        epistemicLabel: 'to_be_confirmed',
      },
      clientResponsibilities: {
        key: 'clientResponsibilities',
        heading: 'Client Responsibilities',
        content: 'To be confirmed.',
        epistemicLabel: 'to_be_confirmed',
      },
      developerResponsibilities: {
        key: 'developerResponsibilities',
        heading: 'Developer Responsibilities',
        content: 'To be confirmed.',
        epistemicLabel: 'to_be_confirmed',
      },
      unresolvedDecisions: {
        key: 'unresolvedDecisions',
        heading: 'Unresolved Decisions',
        content:
          'Run full live analysis once Phases 3–9 are integrated, or draft key open decisions here.',
        epistemicLabel: 'to_be_confirmed',
      },
      technicalConsiderations: {
        key: 'technicalConsiderations',
        heading: 'Technical Considerations',
        content:
          mode === 'deep'
            ? 'To be confirmed — deep technical checklist pending live engine.'
            : 'To be confirmed.',
        epistemicLabel: mode === 'deep' ? 'suggested' : 'to_be_confirmed',
      },
    },
    deliverables: [
      {
        id: 'DEMO-DEL-1',
        title: 'Agreed scope & milestone summary',
        description: 'Document confirmed features, exclusions, and review dates before kickoff.',
        relatedRequirementId: 'DEMO-REQ-001',
        status: 'pending',
        priority: 'HIGH',
        sourceLabel: 'suggested',
      },
    ],
    clientQuestions: [
      {
        id: 'DEMO-Q-1',
        question:
          'What are the must-have deliverables for the first launch versus nice-to-have items for later?',
        reason: 'Prevents scope creep and clarifies MVP priorities.',
        priority: 'HIGH',
        relatedRequirementId: 'DEMO-REQ-001',
      },
    ],
    definitionOfDone: [
      {
        id: 'DEMO-DOD-1',
        description: 'Written client sign-off on agreed scope, deliverables, and timeline.',
        relatedRequirementId: 'DEMO-REQ-002',
        verificationMethod: 'Email or brief approval before development kickoff',
        status: 'pending',
        label: 'suggested',
      },
    ],
    isMock: true,
    generatedAt: '2026-12-27T12:00:00.000Z',
  };
}

export function resolveMockFixture(rawRequest: string, mode: AnalysisMode): ProjectAnalysis {
  const trimmed = rawRequest.trim();

  if (trimmed === ECOMMERCE_REQUEST) {
    return buildEcommerceMock(mode);
  }

  if (trimmed === PORTFOLIO_REQUEST) {
    return buildPortfolioMock(mode);
  }

  if (trimmed === AGRI_AI_REQUEST) {
    return buildAgriAiMock(mode);
  }

  return buildCustomFallbackMock(rawRequest, mode);
}

export { buildAgriAiMock, buildEcommerceMock, buildPortfolioMock };
