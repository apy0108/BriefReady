import type { AnalysisMode, ProjectAnalysis, Requirement } from '@/types/domain';
import { exactEvidence } from './evidence-helper';

export const AGRI_AI_REQUEST =
  'We want an AI-powered agricultural app where farmers photograph diseased leaves and get instant treatment advice. It needs to work in rural areas with weak internet and support local languages.';

export function buildAgriAiMock(mode: AnalysisMode): ProjectAnalysis {
  const essentialRequirements: Requirement[] = [
    {
      id: 'AG-REQ-001',
      title: 'Leaf photo disease detection',
      description:
        'Allow farmers to capture or upload leaf photos for AI-assisted disease identification.',
      category: 'Core AI Workflow',
      status: 'CONFIRMED',
      origin: 'client_explicit',
      evidence: exactEvidence(AGRI_AI_REQUEST, 'photograph diseased leaves'),
      explanation: 'Explicitly requested primary user workflow.',
      priority: 'HIGH',
      dependencies: ['AG-REQ-005'],
    },
    {
      id: 'AG-REQ-002',
      title: 'Instant treatment advice',
      description: 'Return actionable treatment guidance immediately following leaf analysis.',
      category: 'Advisory & Content',
      status: 'UNCLEAR',
      origin: 'client_unclear',
      evidence: exactEvidence(AGRI_AI_REQUEST, 'instant treatment advice'),
      explanation:
        'Unclear on advisory source, chemical vs. organic guidance, liability disclaimers, and latency threshold for "instant".',
      priority: 'HIGH',
      dependencies: ['AG-REQ-001', 'AG-REQ-006'],
    },
    {
      id: 'AG-REQ-003',
      title: 'Low-connectivity rural operation',
      description:
        'Support usage in rural areas where internet connectivity is weak or intermittent.',
      category: 'Field Reliability',
      status: 'UNCLEAR',
      origin: 'client_unclear',
      evidence: exactEvidence(AGRI_AI_REQUEST, 'weak internet'),
      explanation:
        'Unclear whether full offline on-device inference is required or queued photo upload when signal returns.',
      priority: 'HIGH',
      dependencies: ['AG-REQ-001'],
    },
    {
      id: 'AG-REQ-004',
      title: 'Local language support',
      description: 'Provide the app interface and treatment guidance in local languages.',
      category: 'Localization & Accessibility',
      status: 'UNCLEAR',
      origin: 'client_unclear',
      evidence: exactEvidence(AGRI_AI_REQUEST, 'local languages'),
      explanation:
        'Exact languages, scripts, voice/audio accessibility for low-literacy users, and translation ownership are unspecified.',
      priority: 'MEDIUM',
      dependencies: ['AG-REQ-002'],
    },
    {
      id: 'AG-REQ-005',
      title: 'Target crops, diseases, and training dataset',
      description:
        'Specify which crops/diseases are in v1 and whether labeled training data already exists.',
      category: 'AI Scope & Data',
      status: 'MISSING',
      origin: 'ai_gap_prompt',
      evidence: [],
      explanation:
        'No crop list, dataset ownership, or accuracy benchmark is mentioned. Crucial for scoping ML feasibility.',
      priority: 'HIGH',
      dependencies: [],
    },
    {
      id: 'AG-REQ-006',
      title: 'Agronomist review and safety disclaimer',
      description:
        'Define how treatment guidance is validated and clarify legal responsibility for wrong diagnoses.',
      category: 'Trust & Safety',
      status: 'MISSING',
      origin: 'ai_gap_prompt',
      evidence: [],
      explanation:
        'Incorrect pesticide or treatment advice can harm crops and farmer livelihoods; human-review policy is unmentioned.',
      priority: 'HIGH',
      dependencies: ['AG-REQ-002'],
    },
  ];

  const deepAdditions: Requirement[] = [
    {
      id: 'AG-REQ-007',
      title: 'On-device model footprint vs. cloud inference',
      description:
        'Evaluate compressed mobile inference models versus queued server-side inference with image resizing.',
      category: 'Architecture & ML Ops',
      status: 'MISSING',
      origin: 'ai_recommendation',
      evidence: [],
      explanation:
        'AI Recommendation (confirm with client): Directly impacts low-end Android compatibility, offline reliability, and inference cost.',
      priority: 'HIGH',
      dependencies: ['AG-REQ-003', 'AG-REQ-005'],
    },
    {
      id: 'AG-REQ-008',
      title: 'Farmer data privacy and consent',
      description:
        'Clarify whether uploaded leaf photos, GPS coordinates, and farm records are stored or reused to train models.',
      category: 'Security & Privacy',
      status: 'MISSING',
      origin: 'ai_recommendation',
      evidence: [],
      explanation:
        'AI Recommendation (confirm with client): Location-tagged agricultural data requires transparent consent and retention rules.',
      priority: 'MEDIUM',
      dependencies: ['AG-REQ-001'],
    },
    {
      id: 'AG-REQ-009',
      title: 'Model monitoring and low-confidence fallback',
      description:
        'Show uncertainty warnings or escalate to human agronomists when prediction confidence is low.',
      category: 'Edge Cases & Operations',
      status: 'MISSING',
      origin: 'ai_recommendation',
      evidence: [],
      explanation:
        'AI Recommendation (confirm with client): Blurry, dark, or off-crop photos are common in field conditions.',
      priority: 'MEDIUM',
      dependencies: ['AG-REQ-001', 'AG-REQ-006'],
    },
  ];

  const requirements =
    mode === 'deep' ? [...essentialRequirements, ...deepAdditions] : essentialRequirements;

  return {
    projectId: `demo-agri-ai-${mode}`,
    originalRequest: AGRI_AI_REQUEST,
    analysisMode: mode,
    projectContext: {
      title: 'AI Crop-Disease Advisory App',
      projectType: 'Mobile / AI Field Application',
      businessDomain: 'Agriculture Technology (AgriTech)',
      objective:
        'Help farmers identify crop leaf diseases from photos and access localized treatment guidance under weak rural connectivity.',
    },
    requirements,
    insights: [
      {
        id: 'AG-INS-1',
        kind: 'explicit',
        summary:
          'Leaf-photo capture for disease diagnosis is explicitly confirmed as the core workflow.',
      },
      {
        id: 'AG-INS-2',
        kind: 'ambiguous',
        summary:
          '"Instant", "weak internet", and "local languages" each carry major architectural and cost implications.',
      },
      {
        id: 'AG-INS-3',
        kind: 'missing',
        summary:
          'Crop list, training dataset, target mobile OS, agronomist validation, timeline, and budget are absent.',
      },
      {
        id: 'AG-INS-4',
        kind: 'priority',
        summary:
          'Clarify offline inference vs. queued upload and safety disclaimers before committing to ML architecture.',
      },
    ],
    brief: {
      overview: {
        key: 'overview',
        heading: 'Project Overview',
        content:
          'AI-powered agricultural application enabling farmers to photograph diseased leaves for treatment advice, designed for rural low-connectivity areas and local languages.',
        epistemicLabel: 'confirmed',
      },
      objectives: {
        key: 'objectives',
        heading: 'Objectives',
        content:
          'Provide accessible crop-disease guidance via smartphone photos. Adoption metrics, pilot region, and accuracy targets are to be confirmed.',
        epistemicLabel: 'to_be_confirmed',
      },
      confirmedRequirements: {
        key: 'confirmedRequirements',
        heading: 'Confirmed Requirements',
        content:
          '- Capture/analyze diseased leaf photos ("photograph diseased leaves")\n- Low-connectivity awareness ("weak internet") — exact mode unclear\n- Multi-language intent ("local languages") — language list unclear',
        epistemicLabel: 'confirmed',
      },
      features: {
        key: 'features',
        heading: 'Features and Functionality',
        content:
          '- Confirmed: Leaf photo capture for disease analysis.\n- Unclear: Instant advice delivery, offline mode behavior, local languages.\n- To be confirmed: Voice output, weather alerts, agronomist escalation, user history.',
        epistemicLabel: 'to_be_confirmed',
      },
      deliverables: {
        key: 'deliverables',
        heading: 'Deliverables',
        content:
          '- Confirmed: Leaf-photo submission & result workflow.\n- To be confirmed: Curated crop model, localized advisory library, offline sync queue, pilot evaluation report.',
        epistemicLabel: 'suggested',
      },
      timeline: {
        key: 'timeline',
        heading: 'Timeline',
        content: 'To be confirmed — no pilot or launch deadline specified.',
        epistemicLabel: 'to_be_confirmed',
      },
      budget: {
        key: 'budget',
        heading: 'Budget',
        content:
          'To be confirmed — ML dataset/training and ongoing inference budgets are unspecified.',
        epistemicLabel: 'to_be_confirmed',
      },
      clientResponsibilities: {
        key: 'clientResponsibilities',
        heading: 'Client Responsibilities',
        content:
          'To be confirmed — clarify who provides labeled crop images, agronomist-approved advice, and local language translations.',
        epistemicLabel: 'to_be_confirmed',
      },
      developerResponsibilities: {
        key: 'developerResponsibilities',
        heading: 'Developer Responsibilities',
        content:
          'Build agreed mobile/app workflow and integrate selected inference pipeline. Dataset labeling, legal review, and field support are to be confirmed.',
        epistemicLabel: 'suggested',
      },
      unresolvedDecisions: {
        key: 'unresolvedDecisions',
        heading: 'Unresolved Decisions',
        content:
          '- Target crops & diseases for v1.\n- True offline on-device ML vs. queued upload.\n- Exact local languages (and whether audio/voice is needed).\n- Agronomist sign-off and liability disclaimers.\n- Target platforms (Android version, low-end RAM constraints).',
        epistemicLabel: 'to_be_confirmed',
      },
      technicalConsiderations: {
        key: 'technicalConsiderations',
        heading: 'Technical Considerations',
        content:
          mode === 'deep'
            ? 'Suggested (AI recommendations — confirm before committing):\n- Benchmark compressed on-device inference vs. queued cloud upload.\n- Add low-confidence fallback UX for blurry/unsupported photos.\n- Define farmer photo/GPS consent and retention rules.'
            : 'To be confirmed — switch to Deep Analysis for suggested technical considerations.',
        epistemicLabel: mode === 'deep' ? 'suggested' : 'to_be_confirmed',
      },
    },
    deliverables: [
      {
        id: 'AG-DEL-1',
        title: 'Leaf photo capture and analysis screen',
        description: 'Mobile-friendly camera/upload flow designed for outdoor field lighting.',
        relatedRequirementId: 'AG-REQ-001',
        status: 'pending',
        priority: 'HIGH',
        sourceLabel: 'confirmed',
      },
      {
        id: 'AG-DEL-2',
        title: 'Treatment advice content & disclaimer spec',
        description: 'Document agronomist-approved advisory format and safety warnings.',
        relatedRequirementId: 'AG-REQ-006',
        status: 'pending',
        priority: 'HIGH',
        sourceLabel: 'to_be_confirmed',
      },
      {
        id: 'AG-DEL-3',
        title: 'Offline connectivity strategy document',
        description: 'Agree on on-device inference vs. queued upload/retry behavior.',
        relatedRequirementId: 'AG-REQ-003',
        status: 'pending',
        priority: 'HIGH',
        sourceLabel: 'suggested',
      },
      {
        id: 'AG-DEL-4',
        title: 'Localization glossary for initial languages',
        description:
          'Translated UI strings and farming terminology for confirmed regional languages.',
        relatedRequirementId: 'AG-REQ-004',
        status: 'pending',
        priority: 'MEDIUM',
        sourceLabel: 'to_be_confirmed',
      },
    ],
    clientQuestions: [
      {
        id: 'AG-Q-1',
        question:
          'Which specific crops and diseases must be supported in v1, and do you already have a labeled photo dataset?',
        reason:
          'Defines ML scope, accuracy expectations, and whether data collection must precede development.',
        priority: 'HIGH',
        relatedRequirementId: 'AG-REQ-005',
      },
      {
        id: 'AG-Q-2',
        question:
          'When farmers have weak or no internet, must disease detection run completely offline on the phone, or is queuing photos to analyze once signal returns acceptable?',
        reason:
          'On-device offline ML and queued cloud inference differ substantially in device requirements and effort.',
        priority: 'HIGH',
        relatedRequirementId: 'AG-REQ-003',
      },
      {
        id: 'AG-Q-3',
        question:
          'Who will review and approve the treatment advice, and what safety disclaimer should be shown for uncertain diagnoses?',
        reason: 'Protects farmers from harmful recommendations and clarifies legal responsibility.',
        priority: 'HIGH',
        relatedRequirementId: 'AG-REQ-006',
      },
      {
        id: 'AG-Q-4',
        question:
          'Which exact local languages are needed at launch, and is audio/voice guidance helpful for farmers?',
        reason: 'Shapes UI typography, translation workflow, and accessibility design.',
        priority: 'MEDIUM',
        relatedRequirementId: 'AG-REQ-004',
      },
      {
        id: 'AG-Q-5',
        question:
          'What minimum Android/iOS device specifications are common among your pilot farmers?',
        reason:
          'Ensures camera performance and storage footprint work reliably on target hardware.',
        priority: 'LOW',
        relatedRequirementId: 'AG-REQ-001',
      },
    ],
    definitionOfDone: [
      {
        id: 'AG-DOD-1',
        description:
          'Farmer can capture or upload a leaf photo and view a clear diagnostic result card.',
        relatedRequirementId: 'AG-REQ-001',
        verificationMethod: 'Tested on representative target mobile device with sample leaf images',
        status: 'pending',
        label: 'confirmed',
      },
      {
        id: 'AG-DOD-2',
        description:
          'Agreed offline/weak-connectivity behavior succeeds under simulated airplane/3G mode.',
        relatedRequirementId: 'AG-REQ-003',
        verificationMethod: 'Network throttling & offline toggle QA checklist',
        status: 'pending',
        label: 'to_be_confirmed',
      },
      {
        id: 'AG-DOD-3',
        description:
          'All treatment guidance entries include agronomist sign-off and visible uncertainty disclaimers.',
        relatedRequirementId: 'AG-REQ-006',
        verificationMethod: 'Editorial sign-off by designated agronomy reviewer',
        status: 'pending',
        label: 'suggested',
      },
      {
        id: 'AG-DOD-4',
        description:
          'All confirmed regional languages render without clipped text or broken scripts.',
        relatedRequirementId: 'AG-REQ-004',
        verificationMethod: 'Native-speaker UI review across core screens',
        status: 'pending',
        label: 'to_be_confirmed',
      },
    ],
    isMock: true,
    generatedAt: '2026-12-27T12:00:00.000Z',
  };
}
