import { apiErrorResponseSchema, verifyEvidenceResponseSchema } from '@briefready/schemas';
import type {
  DiscoveredRequirement,
  ProjectContext,
  RequirementDiscoveryData,
} from '@briefready/shared-types';
import { computeSourceFingerprint } from '@briefready/shared-utils';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/index.js';
import { EvidenceVerificationService } from '../src/services/evidence-verification/evidence-verification.service.js';

const PORTFOLIO_TEXT =
  'I need a personal portfolio website to showcase my projects, skills and contact information. I want a clean and modern design that works on mobile and desktop.';

function makeContext(): ProjectContext {
  return {
    projectTitle: 'Personal Portfolio Website',
    projectType: 'Portfolio website',
    domain: 'Personal branding',
    subdomain: null,
    primaryObjective: {
      description: 'Showcase projects, skills, and contact information online.',
      problemAddressed: null,
      intendedOutcome: null,
      basis: 'explicit',
      evidence: 'showcase my projects',
    },
    targetUsers: [],
    secondaryUsers: [],
    stakeholders: [],
    primaryWorkflows: [],
    coreConcepts: [],
    projectCharacteristics: [],
    contextualConsiderations: [],
    unknowns: [],
  };
}

function makeReq(overrides: Partial<DiscoveredRequirement> = {}): DiscoveredRequirement {
  return {
    id: 'REQ-001',
    title: 'Sample Requirement',
    description: 'Description',
    category: 'General',
    requirementType: 'functional',
    status: 'missing',
    basis: 'inferred',
    evidence: null,
    reasoning: 'Reasoning text.',
    importance: 'medium',
    decisionNeeded: true,
    dependencies: [],
    suggestedApproach: null,
    ...overrides,
  };
}

function makeDiscovery(
  requirements: DiscoveredRequirement[],
  extras: Partial<RequirementDiscoveryData> = {},
): RequirementDiscoveryData {
  return {
    discoveredRequirements: requirements,
    discoverySummary: {
      totalRequirements: requirements.length,
      confirmed: requirements.filter((r) => r.status === 'confirmed').length,
      unclear: requirements.filter((r) => r.status === 'unclear').length,
      inferred: requirements.filter((r) => r.status === 'inferred').length,
      missing: requirements.filter((r) => r.status === 'missing').length,
    },
    importantDecisions: [],
    dependencyInsights: [],
    discoveryWarnings: [],
    meta: {
      analysisMode: 'essential',
      provider: 'gemini',
      model: 'gemini-helium',
      promptVersion: '2.0.0',
      unverifiedEvidenceDowngrades: 0,
      duplicatesRemoved: 0,
      invalidDependenciesRemoved: 0,
      circularDependenciesRemoved: 0,
    },
    ...extras,
  };
}

describe('EvidenceVerificationService (Groups B, C, D)', () => {
  const service = new EvidenceVerificationService();

  it('verifies valid confirmed, unclear, inferred, and missing requirements with exact offsets', () => {
    const discovery = makeDiscovery([
      makeReq({
        id: 'REQ-001',
        title: 'Projects Showcase',
        status: 'confirmed',
        basis: 'explicit',
        evidence: { quote: 'showcase my projects', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-002',
        title: 'Visual Design Direction',
        status: 'unclear',
        basis: 'explicit',
        evidence: { quote: 'clean and modern design', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-003',
        title: 'Accessibility checks',
        status: 'inferred',
        basis: 'inferred',
        evidence: null,
      }),
      makeReq({
        id: 'REQ-004',
        title: 'Hosting and Technology Stack',
        status: 'missing',
        basis: 'inferred',
        evidence: null,
      }),
      makeReq({
        id: 'REQ-005',
        title: 'Responsive mobile support',
        status: 'inferred',
        basis: 'inferred',
        evidence: { quote: 'works on mobile and desktop', source: 'original_request' },
      }),
    ]);

    const report = service.verify(
      {
        originalRequest: PORTFOLIO_TEXT,
        projectContext: makeContext(),
        discoveryData: discovery,
        runId: 'run-001',
      },
      { verifiedAt: '2026-12-28T05:00:00.000Z' },
    );

    expect(report.runId).toBe('run-001');
    expect(report.sourceFingerprint).toBe(computeSourceFingerprint(PORTFOLIO_TEXT));
    expect(report.isStale).toBe(false);
    expect(report.summary).toMatchObject({
      totalRequirementsChecked: 5,
      verified: 1,
      partiallyVerified: 1,
      unverified: 2,
      needsReview: 1,
      invalid: 0,
      overallStatus: 'NEEDS_REVIEW',
    });

    for (const evd of report.evidenceRecords) {
      expect(PORTFOLIO_TEXT.slice(evd.startOffset, evd.endOffset)).toBe(evd.exactQuote);
    }
    expect(report.requirementAudits[0]?.evidenceRelationship).toBe('directly_supports');
    expect(report.requirementAudits[1]?.evidenceRelationship).toBe('partially_supports');
    expect(report.requirementAudits[2]?.evidenceRelationship).toBe('no_evidence_available');
    expect(report.requirementAudits[4]?.evidenceRelationship).toBe('contextually_supports');
  });

  it('catches unsupported confirmed, unsupported unclear, invalid quotes, inferred explicit misuse, and missing with quote', () => {
    const discovery = makeDiscovery([
      makeReq({
        id: 'REQ-001',
        title: 'Confirmed no quote',
        status: 'confirmed',
        basis: 'explicit',
        evidence: null,
      }),
      makeReq({
        id: 'REQ-002',
        title: 'Confirmed fabricated paraphrase',
        status: 'confirmed',
        basis: 'explicit',
        evidence: { quote: 'supports responsive web design', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-003',
        title: 'Unclear no quote',
        status: 'unclear',
        basis: 'explicit',
        evidence: null,
      }),
      makeReq({
        id: 'REQ-004',
        title: 'Inferred pretending explicit',
        status: 'inferred',
        basis: 'explicit',
        evidence: { quote: 'nonexistent trigger quote', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-005',
        title: 'Missing with unexpected quote',
        status: 'missing',
        basis: 'inferred',
        evidence: { quote: 'skills', source: 'original_request' },
      }),
    ]);

    const report = service.verify({
      originalRequest: PORTFOLIO_TEXT,
      projectContext: makeContext(),
      discoveryData: discovery,
    });

    const issueTypes = report.issues.map((i) => i.issueType);
    expect(issueTypes).toContain('UNSUPPORTED_CONFIRMED_CLAIM');
    expect(issueTypes).toContain('INVALID_QUOTATION');
    expect(issueTypes).toContain('UNSUPPORTED_UNCLEAR_CLAIM');
    expect(issueTypes).toContain('CLASSIFICATION_MISMATCH');

    expect(report.requirementAudits[0]?.finalClassification).toBe('missing');
    expect(report.requirementAudits[1]?.finalClassification).toBe('missing');
    expect(report.requirementAudits[3]?.finalClassification).toBe('inferred');
    expect(report.summary.invalid).toBe(4);
    expect(report.summary.overallStatus).toBe('INVALID');
  });

  it('tracks shared/duplicate evidence, contradictory evidence, and validates external claims (source IDs, offsets, req IDs)', () => {
    const discovery = makeDiscovery(
      [
        makeReq({
          id: 'REQ-001',
          title: 'Projects gallery',
          status: 'confirmed',
          basis: 'explicit',
          evidence: { quote: 'showcase my projects', source: 'original_request' },
        }),
        makeReq({
          id: 'REQ-002',
          title: 'Projects detail view',
          status: 'confirmed',
          basis: 'explicit',
          evidence: { quote: 'showcase my projects', source: 'original_request' },
        }),
      ],
      {
        contradictions: [
          {
            id: 'CON-001',
            title: 'Sample conflict',
            description: 'Conflict involving projects quote.',
            evidenceQuotes: ['showcase my projects'],
            severity: 'high',
            resolutionNeeded: 'Confirm scope.',
          },
        ],
      },
    );

    const report = service.verify({
      originalRequest: PORTFOLIO_TEXT,
      projectContext: makeContext(),
      discoveryData: discovery,
      evidenceClaims: [
        { requirementId: 'REQ-999', sourceId: 'SRC-001', quote: 'skills' },
        { requirementId: 'REQ-001', sourceId: 'SRC-999', quote: 'skills' },
        { requirementId: 'REQ-001', sourceId: 'SRC-002', quote: 'skills' },
        {
          requirementId: 'REQ-001',
          sourceId: 'SRC-001',
          quote: 'skills',
          startOffset: 0,
          endOffset: 6,
        },
        { requirementId: 'REQ-001', sourceId: 'SRC-001', quote: 'skills' },
        { requirementId: 'REQ-001', sourceId: 'SRC-001', quote: 'skills' },
      ],
    });

    expect(report.evidenceRecords[0]?.requirementIds).toEqual(['REQ-001', 'REQ-002']);
    const issueTypes = report.issues.map((i) => i.issueType);
    expect(issueTypes).toContain('CONTRADICTORY_EVIDENCE');
    expect(issueTypes).toContain('INVALID_REQUIREMENT_REFERENCE');
    expect(issueTypes).toContain('INVALID_SOURCE_REFERENCE');
    expect(issueTypes).toContain('INVALID_SOURCE_POSITION');
    expect(issueTypes).toContain('DUPLICATE_EVIDENCE');
  });

  it('tracks multiple occurrences of the same phrase deterministically', () => {
    const repeated = 'Simple design for web. We want simple design on mobile too.';
    const discovery = makeDiscovery([
      makeReq({
        id: 'REQ-001',
        title: 'Simple design',
        status: 'unclear',
        basis: 'explicit',
        evidence: { quote: 'simple design', source: 'original_request' },
      }),
    ]);

    const report = service.verify({
      originalRequest: repeated,
      projectContext: makeContext(),
      discoveryData: discovery,
    });

    const record = report.evidenceRecords[0];
    expect(record?.occurrenceCount).toBe(2);
    expect(record?.otherOccurrences).toHaveLength(1);
    expect(repeated.slice(record!.startOffset, record!.endOffset)).toBe('Simple design');
  });

  it('Test 1, 2, 3, 4: Portfolio all 5 phrases, fabricated login quote rejected, inferred infra never explicit, and end-of-string offsets exact', () => {
    const discovery = makeDiscovery([
      makeReq({
        id: 'REQ-001',
        title: 'Projects showcase',
        status: 'confirmed',
        basis: 'explicit',
        evidence: { quote: 'showcase my projects', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-002',
        title: 'Skills display',
        status: 'confirmed',
        basis: 'explicit',
        evidence: { quote: 'skills', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-003',
        title: 'Contact information',
        status: 'confirmed',
        basis: 'explicit',
        evidence: { quote: 'contact information', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-004',
        title: 'Clean and modern design',
        status: 'unclear',
        basis: 'explicit',
        evidence: { quote: 'clean and modern design', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-005',
        title: 'Responsive mobile and desktop',
        status: 'confirmed',
        basis: 'explicit',
        // Quote near the very end of the source string (before trailing '.')
        evidence: { quote: 'works on mobile and desktop', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-006',
        title: 'Secure user authentication',
        status: 'confirmed',
        basis: 'explicit',
        // Fabricated quotation NOT in the original request
        evidence: {
          quote: 'Users can create an account and log in securely.',
          source: 'original_request',
        },
      }),
      makeReq({ id: 'REQ-007', title: 'Hosting', status: 'inferred', basis: 'inferred', evidence: null }),
      makeReq({ id: 'REQ-008', title: 'Domain', status: 'inferred', basis: 'inferred', evidence: null }),
      makeReq({ id: 'REQ-009', title: 'Technology stack', status: 'missing', basis: 'inferred', evidence: null }),
      makeReq({ id: 'REQ-010', title: 'Content management', status: 'inferred', basis: 'inferred', evidence: null }),
    ]);

    const report = service.verify({
      originalRequest: PORTFOLIO_TEXT,
      projectContext: makeContext(),
      discoveryData: discovery,
    });

    // Test 1: all 5 real phrases matched as evidence records
    const quotes = report.evidenceRecords.map((r) => r.exactQuote);
    expect(quotes).toEqual(
      expect.arrayContaining([
        'showcase my projects',
        'skills',
        'contact information',
        'clean and modern design',
        'works on mobile and desktop',
      ]),
    );

    // Test 2: fabricated login quote rejected and never added to evidenceRecords
    expect(quotes).not.toContain('Users can create an account and log in securely.');
    const fabricatedAudit = report.requirementAudits.find((a) => a.requirementId === 'REQ-006');
    expect(fabricatedAudit?.verificationStatus).toBe('INVALID');
    expect(fabricatedAudit?.finalClassification).toBe('missing');
    expect(fabricatedAudit?.evidenceIds).toEqual([]);

    // Test 3: inferred/missing infrastructure never classified as explicit/VERIFIED
    for (const reqId of ['REQ-007', 'REQ-008', 'REQ-009', 'REQ-010']) {
      const audit = report.requirementAudits.find((a) => a.requirementId === reqId);
      expect(audit?.verificationStatus).toBe('UNVERIFIED');
      expect(audit?.evidenceRelationship).toBe('no_evidence_available');
    }

    // Test 4: strict slice invariant on every verified evidence record, including end-of-text quote
    for (const evd of report.evidenceRecords) {
      expect(PORTFOLIO_TEXT.slice(evd.startOffset, evd.endOffset)).toBe(evd.exactQuote);
    }
    const endQuote = report.evidenceRecords.find((r) => r.exactQuote === 'works on mobile and desktop');
    expect(endQuote?.endOffset).toBe(PORTFOLIO_TEXT.length - 1);
  });

  it('Test 5: detects source fingerprint change when original request is modified', () => {
    const originalReport = service.verify({
      originalRequest: PORTFOLIO_TEXT,
      projectContext: makeContext(),
      discoveryData: makeDiscovery([]),
    });

    const modifiedRequest = `${PORTFOLIO_TEXT} Include a blog section.`;
    const modifiedFingerprint = computeSourceFingerprint(modifiedRequest);
    expect(modifiedFingerprint).not.toBe(originalReport.sourceFingerprint);
  });

  it('evaluates shared evidence independently per requirement without noisy DUPLICATE_EVIDENCE warning', () => {
    const discovery = makeDiscovery([
      makeReq({
        id: 'REQ-001',
        title: 'Projects Showcase Section',
        status: 'confirmed',
        basis: 'explicit',
        evidence: { quote: 'showcase my projects', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-006',
        title: 'Project Case Study Detail Views',
        status: 'confirmed',
        basis: 'explicit',
        parentRequirementId: 'REQ-001',
        evidence: { quote: 'showcase my projects', source: 'original_request' },
      }),
      makeReq({
        id: 'REQ-007',
        title: 'Interactive Case Study Timeline',
        status: 'inferred',
        basis: 'inferred',
        evidence: { quote: 'showcase my projects', source: 'original_request' },
      }),
    ]);

    const report = service.verify({
      originalRequest: PORTFOLIO_TEXT,
      projectContext: makeContext(),
      discoveryData: discovery,
    });

    // Shared EVD-001 record preserved with exact offsets & all linked requirement IDs
    expect(report.evidenceRecords).toHaveLength(1);
    const sharedEvd = report.evidenceRecords[0]!;
    expect(sharedEvd.exactQuote).toBe('showcase my projects');
    expect(PORTFOLIO_TEXT.slice(sharedEvd.startOffset, sharedEvd.endOffset)).toBe(
      sharedEvd.exactQuote,
    );
    expect(sharedEvd.requirementIds).toEqual(['REQ-001', 'REQ-006', 'REQ-007']);

    // No DUPLICATE_EVIDENCE warning emitted merely for legitimately shared evidence
    expect(report.issues.filter((i) => i.issueType === 'DUPLICATE_EVIDENCE')).toHaveLength(0);
    expect(report.summary.duplicateEvidenceCount).toBe(0);

    // REQ-001 is directly supported (VERIFIED)
    const req1 = report.requirementAudits.find((a) => a.requirementId === 'REQ-001');
    expect(req1?.verificationStatus).toBe('VERIFIED');
    expect(req1?.evidenceRelationship).toBe('directly_supports');

    // REQ-006 is only partially supported (PARTIALLY_VERIFIED) and flags unsupported details
    const req6 = report.requirementAudits.find((a) => a.requirementId === 'REQ-006');
    expect(req6?.verificationStatus).toBe('PARTIALLY_VERIFIED');
    expect(req6?.evidenceRelationship).toBe('partially_supports');
    expect(req6?.explanation).toContain('case');
    expect(req6?.explanation).toContain('study');
    expect(req6?.explanation).toContain('detail');

    // REQ-007 inferred item stays PARTIALLY_VERIFIED and lists unsupported details
    const req7 = report.requirementAudits.find((a) => a.requirementId === 'REQ-007');
    expect(req7?.verificationStatus).toBe('PARTIALLY_VERIFIED');
    expect(req7?.evidenceRelationship).toBe('contextually_supports');
    expect(req7?.explanation).toContain('timeline');

    // Summary counts remain exact and consistent
    expect(report.summary.totalRequirementsChecked).toBe(3);
    expect(report.summary.verified).toBe(1);
    expect(report.summary.partiallyVerified).toBe(2);
    expect(report.summary.invalid).toBe(0);
  });
});

describe('POST /api/v1/analyses/verify-evidence', () => {
  it('returns 200 with validated VerificationAuditReport and rejects malformed/wrong-content-type input', async () => {
    const app = createApp();

    const validRes = await app.request('/api/v1/analyses/verify-evidence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: PORTFOLIO_TEXT,
        projectContext: makeContext(),
        discoveryData: makeDiscovery([
          makeReq({
            id: 'REQ-001',
            title: 'Contact info',
            status: 'confirmed',
            basis: 'explicit',
            evidence: { quote: 'contact information', source: 'original_request' },
          }),
        ]),
      }),
    });

    expect(validRes.status).toBe(200);
    const parsed = verifyEvidenceResponseSchema.parse(await validRes.json());
    expect(parsed.data.summary.verified).toBe(1);
    expect(parsed.data.summary.overallStatus).toBe('VERIFIED');

    const badType = await app.request('/api/v1/analyses/verify-evidence', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'not-json',
    });
    expect(badType.status).toBe(415);

    const invalidInput = await app.request('/api/v1/analyses/verify-evidence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ originalRequest: '' }),
    });
    expect(invalidInput.status).toBe(400);
    expect(apiErrorResponseSchema.safeParse(await invalidInput.json()).success).toBe(true);

    // Test 7: Invalid JSON body -> 400 INVALID_JSON
    const badJson = await app.request('/api/v1/analyses/verify-evidence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    expect(badJson.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await badJson.json()).error.code).toBe('INVALID_JSON');

    // Test 7: Oversized request -> 413 PAYLOAD_TOO_LARGE
    const oversized = await app.request('/api/v1/analyses/verify-evidence', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': '600000',
      },
      body: '{}',
    });
    expect(oversized.status).toBe(413);
    expect(apiErrorResponseSchema.parse(await oversized.json()).error.code).toBe(
      'PAYLOAD_TOO_LARGE',
    );

    // Test 7: Missing requirement ID -> 400 VALIDATION_ERROR
    const missingReqId = await app.request('/api/v1/analyses/verify-evidence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: PORTFOLIO_TEXT,
        projectContext: makeContext(),
        discoveryData: makeDiscovery([makeReq({ id: '' })]),
      }),
    });
    expect(missingReqId.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await missingReqId.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );

    // Test 7: Invalid source ID, invalid offsets, and invalid quotation via HTTP
    const issuesRes = await app.request('/api/v1/analyses/verify-evidence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalRequest: PORTFOLIO_TEXT,
        projectContext: makeContext(),
        discoveryData: makeDiscovery([
          makeReq({
            id: 'REQ-001',
            title: 'Login',
            status: 'confirmed',
            basis: 'explicit',
            evidence: {
              quote: 'Users can create an account and log in securely.',
              source: 'original_request',
            },
          }),
        ]),
        evidenceClaims: [
          { requirementId: 'REQ-001', sourceId: 'SRC-BAD', quote: 'skills' },
          {
            requirementId: 'REQ-001',
            sourceId: 'SRC-001',
            quote: 'skills',
            startOffset: 0,
            endOffset: 5,
          },
        ],
      }),
    });
    expect(issuesRes.status).toBe(200);
    const issuesParsed = verifyEvidenceResponseSchema.parse(await issuesRes.json());
    const types = issuesParsed.data.issues.map((i) => i.issueType);
    expect(types).toContain('INVALID_QUOTATION');
    expect(types).toContain('INVALID_SOURCE_REFERENCE');
    expect(types).toContain('INVALID_SOURCE_POSITION');
  });
});
