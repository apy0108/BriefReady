import type { AnalysisMode, ProjectAnalysis, Requirement } from '@/types/domain';
import { exactEvidence } from './evidence-helper';

export const PORTFOLIO_REQUEST =
  'I am an independent architect and need a clean minimalist portfolio website with a project gallery and contact form. It should feel calm and editorial and load quickly on mobile.';

export function buildPortfolioMock(mode: AnalysisMode): ProjectAnalysis {
  const essentialRequirements: Requirement[] = [
    {
      id: 'PF-REQ-001',
      title: 'Project gallery',
      description: 'Showcase architectural projects in a browsable gallery format.',
      category: 'Showcase & Content',
      status: 'CONFIRMED',
      origin: 'client_explicit',
      evidence: exactEvidence(PORTFOLIO_REQUEST, 'project gallery'),
      explanation: 'Explicitly requested core section of the portfolio.',
      priority: 'HIGH',
      dependencies: ['PF-REQ-005'],
    },
    {
      id: 'PF-REQ-002',
      title: 'Contact form',
      description: 'Provide a form allowing prospective clients to send inquiries.',
      category: 'Lead Capture',
      status: 'CONFIRMED',
      origin: 'client_explicit',
      evidence: exactEvidence(PORTFOLIO_REQUEST, 'contact form'),
      explanation:
        'Explicitly requested feature; delivery channel (email, CRM, spam protection) remains open.',
      priority: 'HIGH',
      dependencies: [],
    },
    {
      id: 'PF-REQ-003',
      title: 'Calm and editorial tone',
      description:
        'Aesthetic direction described qualitatively without typography or layout benchmarks.',
      category: 'Brand & Visual Direction',
      status: 'UNCLEAR',
      origin: 'client_unclear',
      evidence: exactEvidence(PORTFOLIO_REQUEST, 'calm and editorial'),
      explanation:
        'Subjective creative direction; requires font choices, grid density, and visual references before design starts.',
      priority: 'MEDIUM',
      dependencies: [],
    },
    {
      id: 'PF-REQ-004',
      title: 'Mobile loading speed target',
      description: 'Expectation to load quickly on mobile without a measurable performance budget.',
      category: 'Quality & Usability',
      status: 'UNCLEAR',
      origin: 'client_unclear',
      evidence: exactEvidence(PORTFOLIO_REQUEST, 'load quickly on mobile'),
      explanation:
        'Intent is clear, but "quickly" lacks a concrete target (for example, Lighthouse score or LCP threshold on 4G).',
      priority: 'MEDIUM',
      dependencies: ['PF-REQ-001'],
    },
    {
      id: 'PF-REQ-005',
      title: 'Project photography and case-study copy',
      description:
        'Confirm number of projects, image formats, photo credits, and written text readiness.',
      category: 'Content & Ownership',
      status: 'MISSING',
      origin: 'ai_gap_prompt',
      evidence: [],
      explanation:
        'Architectural portfolios depend heavily on curated high-resolution photography and captions, which are unmentioned.',
      priority: 'HIGH',
      dependencies: ['PF-REQ-001'],
    },
    {
      id: 'PF-REQ-006',
      title: 'Self-editing CMS vs. static site',
      description:
        'Clarify whether the architect needs to add or reorder projects independently after launch.',
      category: 'Content Management',
      status: 'MISSING',
      origin: 'ai_gap_prompt',
      evidence: [],
      explanation:
        'Not stated. Choosing between a lightweight CMS and developer-managed static files changes cost and handoff.',
      priority: 'MEDIUM',
      dependencies: ['PF-REQ-001'],
    },
  ];

  const deepAdditions: Requirement[] = [
    {
      id: 'PF-REQ-007',
      title: 'Spam protection and inquiry routing',
      description:
        'Protect the contact form from bots and specify the destination inbox or notification fallback.',
      category: 'Security & Reliability',
      status: 'MISSING',
      origin: 'ai_recommendation',
      evidence: [],
      explanation:
        'AI Recommendation (confirm with client): Public contact forms quickly receive spam without honeypot/rate limiting.',
      priority: 'MEDIUM',
      dependencies: ['PF-REQ-002'],
    },
    {
      id: 'PF-REQ-008',
      title: 'Responsive image formats and SEO metadata',
      description:
        'Serve AVIF/WebP architectural renders with proper Open Graph and alt-text attributes.',
      category: 'Performance & Discoverability',
      status: 'MISSING',
      origin: 'ai_recommendation',
      evidence: [],
      explanation:
        'AI Recommendation (confirm with client): Supports both mobile speed expectations and search/social sharing.',
      priority: 'LOW',
      dependencies: ['PF-REQ-004', 'PF-REQ-005'],
    },
  ];

  const requirements =
    mode === 'deep' ? [...essentialRequirements, ...deepAdditions] : essentialRequirements;

  return {
    projectId: `demo-portfolio-${mode}`,
    originalRequest: PORTFOLIO_REQUEST,
    analysisMode: mode,
    projectContext: {
      title: 'Independent Architect Portfolio',
      projectType: 'Marketing & Portfolio Website',
      businessDomain: 'Architecture & Creative Services',
      objective:
        'Present completed architectural works calmly and convert visitor inquiries via contact form.',
    },
    requirements,
    insights: [
      {
        id: 'PF-INS-1',
        kind: 'explicit',
        summary:
          'Core scope is well bounded: a project gallery and a contact form for an independent architect.',
      },
      {
        id: 'PF-INS-2',
        kind: 'ambiguous',
        summary:
          '"Calm and editorial" and "load quickly on mobile" should be translated into concrete benchmarks.',
      },
      {
        id: 'PF-INS-3',
        kind: 'missing',
        summary:
          'CMS editing needs, timeline, budget, domain ownership, and content readiness are unmentioned.',
      },
      {
        id: 'PF-INS-4',
        kind: 'priority',
        summary:
          'Clarify project count and photography readiness early, since layout and performance depend on them.',
      },
    ],
    brief: {
      overview: {
        key: 'overview',
        heading: 'Project Overview',
        content:
          'Minimalist portfolio website for an independent architect featuring a project gallery and contact form, optimized for mobile browsing.',
        epistemicLabel: 'confirmed',
      },
      objectives: {
        key: 'objectives',
        heading: 'Objectives',
        content:
          'Showcase architectural projects with an editorial aesthetic and make it easy for prospective clients to get in touch.',
        epistemicLabel: 'confirmed',
      },
      confirmedRequirements: {
        key: 'confirmedRequirements',
        heading: 'Confirmed Requirements',
        content:
          '- Project gallery ("project gallery")\n- Contact form ("contact form")\n- Minimalist portfolio positioning ("clean minimalist portfolio website")',
        epistemicLabel: 'confirmed',
      },
      features: {
        key: 'features',
        heading: 'Features and Functionality',
        content:
          '- Confirmed: Project gallery and contact form.\n- To be confirmed: Individual case-study detail pages, category filters, press/about page, CMS authoring panel.',
        epistemicLabel: 'to_be_confirmed',
      },
      deliverables: {
        key: 'deliverables',
        heading: 'Deliverables',
        content:
          '- Confirmed: Gallery view and contact form.\n- To be confirmed: CMS setup, custom domain connection, SEO metadata, photography retouching.',
        epistemicLabel: 'suggested',
      },
      timeline: {
        key: 'timeline',
        heading: 'Timeline',
        content:
          'To be confirmed — no launch date or milestone schedule was included in the request.',
        epistemicLabel: 'to_be_confirmed',
      },
      budget: {
        key: 'budget',
        heading: 'Budget',
        content: 'To be confirmed — no budget range was mentioned.',
        epistemicLabel: 'to_be_confirmed',
      },
      clientResponsibilities: {
        key: 'clientResponsibilities',
        heading: 'Client Responsibilities',
        content:
          'To be confirmed — confirm delivery of project photos, photographer credits, biography text, and destination email address.',
        epistemicLabel: 'to_be_confirmed',
      },
      developerResponsibilities: {
        key: 'developerResponsibilities',
        heading: 'Developer Responsibilities',
        content:
          'Design/build responsive gallery and contact form. CMS training, hosting administration, and ongoing edits are to be confirmed.',
        epistemicLabel: 'suggested',
      },
      unresolvedDecisions: {
        key: 'unresolvedDecisions',
        heading: 'Unresolved Decisions',
        content:
          '- Reference portfolios for "calm and editorial" direction.\n- Concrete mobile speed target.\n- Static build vs. self-editable CMS.\n- Timeline, budget, hosting, and domain setup.',
        epistemicLabel: 'to_be_confirmed',
      },
      technicalConsiderations: {
        key: 'technicalConsiderations',
        heading: 'Technical Considerations',
        content:
          mode === 'deep'
            ? 'Suggested (AI recommendations — confirm before committing):\n- Serve optimized WebP/AVIF responsive images for fast mobile loads.\n- Add lightweight spam protection and delivery verification for the contact form.\n- Confirm hosting provider and SEO Open Graph metadata.'
            : 'To be confirmed — switch to Deep Analysis for suggested technical considerations.',
        epistemicLabel: mode === 'deep' ? 'suggested' : 'to_be_confirmed',
      },
    },
    deliverables: [
      {
        id: 'PF-DEL-1',
        title: 'Architectural project gallery',
        description:
          'Responsive gallery presenting client-supplied project photography and captions.',
        relatedRequirementId: 'PF-REQ-001',
        status: 'pending',
        priority: 'HIGH',
        sourceLabel: 'confirmed',
      },
      {
        id: 'PF-DEL-2',
        title: 'Contact inquiry form',
        description:
          'Accessible form with validation, submission confirmation, and inquiry routing.',
        relatedRequirementId: 'PF-REQ-002',
        status: 'pending',
        priority: 'HIGH',
        sourceLabel: 'confirmed',
      },
      {
        id: 'PF-DEL-3',
        title: 'Editorial style reference sheet',
        description:
          'Typography, spacing, and 2–3 reference sites confirming the calm editorial look.',
        relatedRequirementId: 'PF-REQ-003',
        status: 'pending',
        priority: 'MEDIUM',
        sourceLabel: 'to_be_confirmed',
      },
      {
        id: 'PF-DEL-4',
        title: 'Content editing workflow (CMS)',
        description:
          'Optional lightweight CMS if client wants to publish future projects independently.',
        relatedRequirementId: 'PF-REQ-006',
        status: 'pending',
        priority: 'MEDIUM',
        sourceLabel: 'suggested',
      },
    ],
    clientQuestions: [
      {
        id: 'PF-Q-1',
        question:
          'How many projects should be featured at launch, and are high-resolution images and written descriptions ready?',
        reason: 'Determines gallery layout rhythm, image optimization work, and launch timeline.',
        priority: 'HIGH',
        relatedRequirementId: 'PF-REQ-005',
      },
      {
        id: 'PF-Q-2',
        question:
          'Would you like to add or edit projects yourself through a CMS, or prefer occasional developer updates?',
        reason: 'Directly affects architecture, maintenance effort, and hosting costs.',
        priority: 'MEDIUM',
        relatedRequirementId: 'PF-REQ-006',
      },
      {
        id: 'PF-Q-3',
        question:
          'Could you share 2–3 architecture or design sites that capture the "calm and editorial" feel you envision?',
        reason: 'Aligns typography, whitespace, and photography presentation before design starts.',
        priority: 'MEDIUM',
        relatedRequirementId: 'PF-REQ-003',
      },
      {
        id: 'PF-Q-4',
        question:
          'Where should contact form submissions be delivered, and do you already own your domain name?',
        reason: 'Required to complete launch configuration cleanly.',
        priority: 'LOW',
        relatedRequirementId: 'PF-REQ-002',
      },
    ],
    definitionOfDone: [
      {
        id: 'PF-DOD-1',
        description:
          'All supplied architectural projects display cleanly in the gallery on mobile and desktop.',
        relatedRequirementId: 'PF-REQ-001',
        verificationMethod: 'Cross-device visual review against client asset list',
        status: 'pending',
        label: 'to_be_confirmed',
      },
      {
        id: 'PF-DOD-2',
        description:
          'Contact form validates required fields and successfully delivers a test inquiry.',
        relatedRequirementId: 'PF-REQ-002',
        verificationMethod: 'End-to-end test submission confirmed in target inbox',
        status: 'pending',
        label: 'suggested',
      },
      {
        id: 'PF-DOD-3',
        description:
          'Mobile page loads meet the agreed numeric speed target (e.g., LCP under agreed seconds).',
        relatedRequirementId: 'PF-REQ-004',
        verificationMethod: 'Lighthouse mobile audit report shared with client',
        status: 'pending',
        label: 'to_be_confirmed',
      },
      {
        id: 'PF-DOD-4',
        description:
          'Editorial design sign-off obtained against approved typography and spacing references.',
        relatedRequirementId: 'PF-REQ-003',
        verificationMethod: 'Client written approval prior to launch',
        status: 'pending',
        label: 'suggested',
      },
    ],
    isMock: true,
    generatedAt: '2026-12-27T12:00:00.000Z',
  };
}
