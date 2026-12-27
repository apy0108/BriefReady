import { findQuoteInText } from '@briefready/shared-utils';
import type {
  ContextBasis,
  ContextualConsideration,
  ProjectContext,
  ProjectContextItem,
  ProjectWorkflow,
} from './project-understanding.types.js';

interface GroundingCheckResult {
  basis: ContextBasis;
  evidence: string | null;
  downgraded: boolean;
}

/**
 * Verifies any quote claimed as "explicit" against the actual client request verbatim.
 * If missing or non-verbatim, downgrades basis to "inferred" and strips fabricated text.
 */
function verifyBasisAndEvidence(
  sourceText: string,
  basis: ContextBasis,
  evidence: string | null,
): GroundingCheckResult {
  if (basis === 'explicit') {
    const match = findQuoteInText(sourceText, evidence);
    if (!match) {
      return {
        basis: 'inferred',
        evidence: null,
        downgraded: true,
      };
    }
    return {
      basis: 'explicit',
      evidence: match.exactQuote,
      downgraded: false,
    };
  }

  if (basis === 'inferred') {
    const match = findQuoteInText(sourceText, evidence);
    return {
      basis: 'inferred',
      evidence: match ? match.exactQuote : null,
      downgraded: false,
    };
  }

  return {
    basis: 'unknown',
    evidence: null,
    downgraded: false,
  };
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function normalizeNullableText(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = normalizeText(value);
  return trimmed.length > 0 ? trimmed : null;
}

export interface NormalizeContextResult {
  projectContext: ProjectContext;
  unverifiedEvidenceDowngrades: number;
}

export function normalizeProjectContext(
  rawContext: ProjectContext,
  originalRequest: string,
): NormalizeContextResult {
  let downgrades = 0;

  const normalizeItem = (item: ProjectContextItem): ProjectContextItem => {
    const check = verifyBasisAndEvidence(originalRequest, item.basis, item.evidence);
    if (check.downgraded) downgrades += 1;

    return {
      name: normalizeText(item.name),
      ...(item.description !== undefined ? { description: normalizeText(item.description) } : {}),
      basis: check.basis,
      evidence: check.evidence,
    };
  };

  const normalizeWorkflow = (wf: ProjectWorkflow): ProjectWorkflow => {
    const check = verifyBasisAndEvidence(originalRequest, wf.basis, wf.evidence);
    if (check.downgraded) downgrades += 1;

    return {
      name: normalizeText(wf.name),
      description: normalizeText(wf.description),
      actors: Array.from(new Set(wf.actors.map(normalizeText).filter((a) => a.length > 0))),
      input: normalizeNullableText(wf.input),
      output: normalizeNullableText(wf.output),
      basis: check.basis,
      evidence: check.evidence,
    };
  };

  const normalizeConsideration = (c: ContextualConsideration): ContextualConsideration => {
    const check = verifyBasisAndEvidence(originalRequest, c.basis, c.evidence);
    if (check.downgraded) downgrades += 1;

    return {
      area: normalizeText(c.area),
      reason: normalizeText(c.reason),
      basis: check.basis,
      evidence: check.evidence,
    };
  };

  const objCheck = verifyBasisAndEvidence(
    originalRequest,
    rawContext.primaryObjective.basis,
    rawContext.primaryObjective.evidence,
  );
  if (objCheck.downgraded) downgrades += 1;

  const projectContext: ProjectContext = {
    projectTitle: normalizeText(rawContext.projectTitle),
    projectType: normalizeText(rawContext.projectType),
    domain: normalizeText(rawContext.domain),
    subdomain: normalizeNullableText(rawContext.subdomain),
    primaryObjective: {
      description: normalizeText(rawContext.primaryObjective.description),
      problemAddressed: normalizeNullableText(rawContext.primaryObjective.problemAddressed),
      intendedOutcome: normalizeNullableText(rawContext.primaryObjective.intendedOutcome),
      basis: objCheck.basis,
      evidence: objCheck.evidence,
    },
    targetUsers: rawContext.targetUsers.map(normalizeItem),
    secondaryUsers: rawContext.secondaryUsers.map(normalizeItem),
    stakeholders: rawContext.stakeholders.map(normalizeItem),
    primaryWorkflows: rawContext.primaryWorkflows.map(normalizeWorkflow),
    coreConcepts: rawContext.coreConcepts.map(normalizeItem),
    projectCharacteristics: rawContext.projectCharacteristics.map(normalizeItem),
    contextualConsiderations: rawContext.contextualConsiderations.map(normalizeConsideration),
    unknowns: rawContext.unknowns.map((u) => ({
      topic: normalizeText(u.topic),
      description: normalizeText(u.description),
    })),
  };

  return {
    projectContext,
    unverifiedEvidenceDowngrades: downgrades,
  };
}
