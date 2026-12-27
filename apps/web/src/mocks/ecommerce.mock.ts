import type { AnalysisMode, ProjectAnalysis, Requirement } from '@/types/domain';
import { exactEvidence } from './evidence-helper';

export const ECOMMERCE_REQUEST =
  'Build an e-commerce website with product listings and modern design. Deliver it within two weeks.';

export function buildEcommerceMock(mode: AnalysisMode): ProjectAnalysis {
  const essentialRequirements: Requirement[] = [
    {
      id: 'EC-REQ-001',
      title: 'Product listings',
      description: 'Display a structured catalog of products with browsing support.',
      category: 'Catalog & Presentation',
      status: 'CONFIRMED',
      origin: 'client_explicit',
      evidence: exactEvidence(ECOMMERCE_REQUEST, 'product listings'),
      explanation: 'Explicitly stated in the client request as a core capability.',
      priority: 'HIGH',
      dependencies: ['EC-REQ-003'],
    },
    {
      id: 'EC-REQ-002',
      title: 'Design direction',
      description:
        'Visual aesthetic described as modern, without concrete references or brand rules.',
      category: 'Visual Design',
      status: 'UNCLEAR',
      origin: 'client_unclear',
      evidence: exactEvidence(ECOMMERCE_REQUEST, 'modern design'),
      explanation:
        'Mentioned verbatim, but "modern design" is subjective and lacks reference sites, brand kit, or mobile layout rules.',
      priority: 'HIGH',
      dependencies: [],
    },
    {
      id: 'EC-REQ-003',
      title: 'Delivery timeline',
      description: 'Deliver the initial agreed website scope within two weeks.',
      category: 'Timeline & Constraints',
      status: 'CONFIRMED',
      origin: 'client_explicit',
      evidence: exactEvidence(ECOMMERCE_REQUEST, 'within two weeks'),
      explanation: 'Explicit deadline stated by the client; constrains MVP feature scope.',
      priority: 'HIGH',
      dependencies: [],
    },
    {
      id: 'EC-REQ-004',
      title: 'Payment gateway and checkout',
      description:
        'Clarify whether online payments, cart, taxes, and order receipts are needed in v1.',
      category: 'Checkout & Payments',
      status: 'MISSING',
      origin: 'ai_gap_prompt',
      evidence: [],
      explanation:
        'Not mentioned in the request. Confirm whether this is a transactional store or a catalog/inquiry storefront before promising the two-week deadline.',
      priority: 'HIGH',
      dependencies: ['EC-REQ-001', 'EC-REQ-003'],
    },
    {
      id: 'EC-REQ-005',
      title: 'Product data, copy, and photography',
      description:
        'Define who supplies SKU data, pricing, descriptions, and high-resolution product images.',
      category: 'Content & Responsibilities',
      status: 'MISSING',
      origin: 'ai_gap_prompt',
      evidence: [],
      explanation:
        'No content ownership is stated. Waiting on product assets frequently stalls two-week launches.',
      priority: 'MEDIUM',
      dependencies: ['EC-REQ-001'],
    },
    {
      id: 'EC-REQ-006',
      title: 'Shipping, inventory, and refund policies',
      description: 'Confirm shipping zones, stock tracking needs, and legal/policy page content.',
      category: 'Operations & Policies',
      status: 'MISSING',
      origin: 'ai_gap_prompt',
      evidence: [],
      explanation:
        'Unmentioned operational decisions needed only if direct online orders are part of the initial scope.',
      priority: 'LOW',
      dependencies: ['EC-REQ-004'],
    },
  ];

  const deepAdditions: Requirement[] = [
    {
      id: 'EC-REQ-007',
      title: 'Checkout security and PCI scope',
      description: 'Use a hosted payment provider to avoid handling raw card details directly.',
      category: 'Security & Compliance',
      status: 'MISSING',
      origin: 'ai_recommendation',
      evidence: [],
      explanation:
        'AI Recommendation (confirm with client): Relevant only if online payments are included in scope.',
      priority: 'HIGH',
      dependencies: ['EC-REQ-004'],
    },
    {
      id: 'EC-REQ-008',
      title: 'Image optimization and catalog performance',
      description: 'Compress and lazy-load product photography for fast mobile storefront loading.',
      category: 'Performance',
      status: 'MISSING',
      origin: 'ai_recommendation',
      evidence: [],
      explanation:
        'AI Recommendation (confirm with client): Image-heavy product listings benefit from responsive image sizing and CDN caching.',
      priority: 'MEDIUM',
      dependencies: ['EC-REQ-001'],
    },
  ];

  const requirements =
    mode === 'deep' ? [...essentialRequirements, ...deepAdditions] : essentialRequirements;

  return {
    projectId: `demo-ecommerce-${mode}`,
    originalRequest: ECOMMERCE_REQUEST,
    analysisMode: mode,
    projectContext: {
      title: 'E-Commerce Storefront',
      projectType: 'Web Application / Storefront',
      businessDomain: 'Retail & E-Commerce',
      objective: 'Launch a web storefront featuring product listings within a two-week window.',
    },
    requirements,
    insights: [
      {
        id: 'EC-INS-1',
        kind: 'explicit',
        summary:
          'Two requirements are explicitly grounded: product listings and a two-week delivery window.',
      },
      {
        id: 'EC-INS-2',
        kind: 'ambiguous',
        summary:
          '"Modern design" needs concrete visual references before design sign-off to prevent revision loops.',
      },
      {
        id: 'EC-INS-3',
        kind: 'missing',
        summary:
          'Checkout, payment gateway, product data ownership, and shipping expectations are not specified.',
      },
      {
        id: 'EC-INS-4',
        kind: 'priority',
        summary:
          'Scope-vs-timeline tension: confirm MVP checkout boundaries immediately to protect the two-week deadline.',
      },
    ],
    brief: {
      overview: {
        key: 'overview',
        heading: 'Project Overview',
        content:
          'Build an e-commerce website featuring product listings with a modern visual direction, targeting delivery within two weeks.',
        epistemicLabel: 'confirmed',
      },
      objectives: {
        key: 'objectives',
        heading: 'Objectives',
        content:
          'Launch an initial web storefront displaying product listings within two weeks. Business KPIs (conversion target, order volume, launch campaign) are to be confirmed.',
        epistemicLabel: 'to_be_confirmed',
      },
      confirmedRequirements: {
        key: 'confirmedRequirements',
        heading: 'Confirmed Requirements',
        content:
          '- Product listings ("product listings")\n- Delivery target: within two weeks ("within two weeks")',
        epistemicLabel: 'confirmed',
      },
      features: {
        key: 'features',
        heading: 'Features and Functionality',
        content:
          '- Confirmed: Product listings catalog view.\n- To be confirmed: Shopping cart, checkout flow, payment gateway, search/filtering, user accounts, admin product management.',
        epistemicLabel: 'to_be_confirmed',
      },
      deliverables: {
        key: 'deliverables',
        heading: 'Deliverables',
        content:
          '- Confirmed: Product listings web pages.\n- To be confirmed: Approved design mockups, payment integration, content migration, analytics setup.',
        epistemicLabel: 'suggested',
      },
      timeline: {
        key: 'timeline',
        heading: 'Timeline',
        content:
          'Client requested delivery within two weeks ("within two weeks"). Exact kickoff date, asset handoff deadline, and review turnaround times are to be confirmed.',
        epistemicLabel: 'confirmed',
      },
      budget: {
        key: 'budget',
        heading: 'Budget',
        content: 'To be confirmed — no budget or payment schedule was stated in the request.',
        epistemicLabel: 'to_be_confirmed',
      },
      clientResponsibilities: {
        key: 'clientResponsibilities',
        heading: 'Client Responsibilities',
        content:
          'To be confirmed — confirm who provides product catalog data, images, brand guidelines, domain access, and timely design approvals.',
        epistemicLabel: 'to_be_confirmed',
      },
      developerResponsibilities: {
        key: 'developerResponsibilities',
        heading: 'Developer Responsibilities',
        content:
          'Implement agreed storefront product listings and responsive layout. Hosting setup, payment integration, and post-launch support remain to be confirmed.',
        epistemicLabel: 'suggested',
      },
      unresolvedDecisions: {
        key: 'unresolvedDecisions',
        heading: 'Unresolved Decisions',
        content:
          '- Visual benchmark for "modern design".\n- Online payment gateway vs. inquiry-only catalog.\n- Budget, SKU count, shipping/tax rules, and content ownership.\n- Feasibility of full transactional e-commerce inside two weeks.',
        epistemicLabel: 'to_be_confirmed',
      },
      technicalConsiderations: {
        key: 'technicalConsiderations',
        heading: 'Technical Considerations',
        content:
          mode === 'deep'
            ? 'Suggested (AI recommendations — confirm before committing):\n- Use a hosted checkout provider (e.g., PCI-offloaded flow) if online payments are required.\n- Optimize and lazy-load product imagery via responsive sizes.\n- Platform/CMS selection, hosting region, and backup policy are to be confirmed.'
            : 'To be confirmed — switch to Deep Analysis for suggested technical considerations.',
        epistemicLabel: mode === 'deep' ? 'suggested' : 'to_be_confirmed',
      },
    },
    deliverables: [
      {
        id: 'EC-DEL-1',
        title: 'Product listings interface',
        description: 'Responsive web pages displaying agreed product listings.',
        relatedRequirementId: 'EC-REQ-001',
        status: 'pending',
        priority: 'HIGH',
        sourceLabel: 'confirmed',
      },
      {
        id: 'EC-DEL-2',
        title: 'Visual design direction approval',
        description:
          'Confirm typography, palette, and 2–3 reference layouts defining "modern design".',
        relatedRequirementId: 'EC-REQ-002',
        status: 'pending',
        priority: 'HIGH',
        sourceLabel: 'to_be_confirmed',
      },
      {
        id: 'EC-DEL-3',
        title: 'Two-week milestone schedule',
        description: 'Agreed breakdown of discovery, build, review, and launch milestones.',
        relatedRequirementId: 'EC-REQ-003',
        status: 'pending',
        priority: 'HIGH',
        sourceLabel: 'confirmed',
      },
      {
        id: 'EC-DEL-4',
        title: 'Checkout and payment integration',
        description: 'Include only if client confirms direct online purchasing for v1.',
        relatedRequirementId: 'EC-REQ-004',
        status: 'pending',
        priority: 'HIGH',
        sourceLabel: 'suggested',
      },
    ],
    clientQuestions: [
      {
        id: 'EC-Q-1',
        question:
          'Should visitors be able to complete purchases and pay online in this first version, or is it a product catalog / inquiry site for now?',
        reason:
          'Directly determines whether cart, payment gateway, tax, and order logic fit inside two weeks.',
        priority: 'HIGH',
        relatedRequirementId: 'EC-REQ-004',
      },
      {
        id: 'EC-Q-2',
        question:
          'Can you share 2–3 reference websites and any existing brand assets (logo, colours, fonts) that reflect what "modern design" means to you?',
        reason:
          'Removes subjective design ambiguity and lowers revision risk under a tight schedule.',
        priority: 'HIGH',
        relatedRequirementId: 'EC-REQ-002',
      },
      {
        id: 'EC-Q-3',
        question:
          'Approximately how many products will launch initially, and will you supply final photos, prices, and descriptions before development begins?',
        reason: 'Catalog size and asset readiness directly affect build time and launch date.',
        priority: 'MEDIUM',
        relatedRequirementId: 'EC-REQ-005',
      },
      {
        id: 'EC-Q-4',
        question:
          'If online orders are included, which shipping regions, tax rules, and return policies should apply?',
        reason: 'Prevents late surprises during checkout configuration.',
        priority: 'LOW',
        relatedRequirementId: 'EC-REQ-006',
      },
    ],
    definitionOfDone: [
      {
        id: 'EC-DOD-1',
        description:
          'All agreed product listings render accurately on desktop and mobile viewports.',
        relatedRequirementId: 'EC-REQ-001',
        verificationMethod: 'Manual QA walkthrough against approved product spreadsheet',
        status: 'pending',
        label: 'suggested',
      },
      {
        id: 'EC-DOD-2',
        description: 'Agreed v1 scope is deployed and accessible within two weeks of kickoff.',
        relatedRequirementId: 'EC-REQ-003',
        verificationMethod: 'Live staging/production URL sign-off date check',
        status: 'pending',
        label: 'to_be_confirmed',
      },
      {
        id: 'EC-DOD-3',
        description:
          'Visual design approved against written reference criteria (replacing vague "modern design").',
        relatedRequirementId: 'EC-REQ-002',
        verificationMethod: 'Written client sign-off on final mockups/staging build',
        status: 'pending',
        label: 'to_be_confirmed',
      },
      {
        id: 'EC-DOD-4',
        description:
          'End-to-end checkout test transaction succeeds (applicable only if online payments are confirmed).',
        relatedRequirementId: 'EC-REQ-004',
        verificationMethod: 'Sandbox test order + receipt verification',
        status: 'pending',
        label: 'suggested',
      },
    ],
    isMock: true,
    generatedAt: '2026-12-27T12:00:00.000Z',
  };
}
