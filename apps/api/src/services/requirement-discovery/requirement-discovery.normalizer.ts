import { findQuoteInText } from '@briefready/shared-utils';
import type {
  DependencyInsight,
  DiscoveredRequirement,
  DiscoveryStatus,
  DiscoverySummary,
  MissingInformationItem,
  ProjectScopeSummary,
  RawRequirementDiscoveryOutput,
  RequirementAmbiguity,
  RequirementContradiction,
  RiskOrConstraint,
} from './requirement-discovery.types.js';

const STATUS_RANK: Record<DiscoveryStatus, number> = {
  confirmed: 4,
  unclear: 3,
  inferred: 2,
  missing: 1,
};

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function hasPath(
  adj: Map<string, string[]>,
  start: string,
  target: string,
  visited = new Set<string>(),
): boolean {
  if (start === target) return true;
  if (visited.has(start)) return false;
  visited.add(start);
  const nextNodes = adj.get(start) ?? [];
  for (const next of nextNodes) {
    if (hasPath(adj, next, target, visited)) return true;
  }
  return false;
}

export interface NormalizeDiscoveryResult {
  projectScope?: ProjectScopeSummary;
  discoveredRequirements: DiscoveredRequirement[];
  discoverySummary: DiscoverySummary;
  importantDecisions: string[];
  missingInformation?: MissingInformationItem[];
  ambiguities?: RequirementAmbiguity[];
  dependencyInsights: DependencyInsight[];
  contradictions?: RequirementContradiction[];
  risksAndConstraints?: RiskOrConstraint[];
  discoveryWarnings: string[];
  unverifiedEvidenceDowngrades: number;
  duplicatesRemoved: number;
  invalidDependenciesRemoved: number;
  circularDependenciesRemoved: number;
}

export function normalizeDiscoveryOutput(
  raw: RawRequirementDiscoveryOutput,
  originalRequest: string,
): NormalizeDiscoveryResult {
  const warnings: string[] = [];
  let unverifiedEvidenceDowngrades = 0;
  let duplicatesRemoved = 0;
  let invalidDependenciesRemoved = 0;
  let circularDependenciesRemoved = 0;

  // 1. Validate evidence verbatim & enforce classification invariants.
  const verifiedItems: DiscoveredRequirement[] = raw.discoveredRequirements.map((item) => {
    const title = normalizeText(item.title);
    const description = normalizeText(item.description);
    const category = normalizeText(item.category);
    const reasoning = normalizeText(item.reasoning);
    const suggestedApproach = item.suggestedApproach ? normalizeText(item.suggestedApproach) : null;
    const associatedAmbiguity = item.associatedAmbiguity
      ? normalizeText(item.associatedAmbiguity)
      : null;
    const clarificationQuestion = item.clarificationQuestion
      ? normalizeText(item.clarificationQuestion)
      : null;

    if (item.status === 'missing') {
      if (item.evidence !== null) {
        warnings.push(`Stripped unexpected evidence from missing requirement "${title}".`);
      }
      return {
        ...item,
        title,
        description,
        category,
        reasoning,
        suggestedApproach,
        associatedAmbiguity,
        clarificationQuestion,
        basis: 'inferred',
        evidence: null,
      };
    }

    if (item.status === 'inferred') {
      // Inferred items must NEVER be presented as confirmed / explicit.
      let verifiedTrigger = null;
      if (item.evidence !== null) {
        const match = findQuoteInText(originalRequest, item.evidence.quote);
        if (match) {
          verifiedTrigger = {
            quote: match.exactQuote,
            source: 'original_request' as const,
          };
        } else {
          unverifiedEvidenceDowngrades += 1;
          warnings.push(
            `Stripped unverified trigger quote from inferred requirement "${title}".`,
          );
        }
      }
      return {
        ...item,
        title,
        description,
        category,
        reasoning,
        suggestedApproach,
        associatedAmbiguity,
        clarificationQuestion,
        status: 'inferred',
        basis: 'inferred',
        evidence: verifiedTrigger,
      };
    }

    // confirmed / unclear MUST carry a verified verbatim substring quote.
    const match = findQuoteInText(originalRequest, item.evidence?.quote);
    if (!match) {
      unverifiedEvidenceDowngrades += 1;
      warnings.push(
        `Requirement "${title}" claimed status "${item.status}" without a verified verbatim quote and was downgraded to "missing".`,
      );
      return {
        ...item,
        title,
        description,
        category,
        reasoning,
        suggestedApproach,
        associatedAmbiguity,
        clarificationQuestion,
        status: 'missing',
        basis: 'inferred',
        evidence: null,
        decisionNeeded: true,
      };
    }

    return {
      ...item,
      title,
      description,
      category,
      reasoning,
      suggestedApproach,
      associatedAmbiguity,
      clarificationQuestion,
      evidence: {
        quote: match.exactQuote,
        source: 'original_request',
      },
    };
  });

  // 2. Deduplicate by normalized title, preserving stronger evidence status.
  const dedupedByKey = new Map<string, DiscoveredRequirement>();
  const oldIdToKeptOldId = new Map<string, string>();

  for (const item of verifiedItems) {
    const key = normalizeTitleKey(item.title);
    const existing = dedupedByKey.get(key);
    if (!existing) {
      dedupedByKey.set(key, item);
      oldIdToKeptOldId.set(item.id, item.id);
      continue;
    }

    duplicatesRemoved += 1;
    if (STATUS_RANK[item.status] > STATUS_RANK[existing.status]) {
      oldIdToKeptOldId.set(existing.id, item.id);
      oldIdToKeptOldId.set(item.id, item.id);
      dedupedByKey.set(key, item);
    } else {
      oldIdToKeptOldId.set(item.id, existing.id);
    }
  }

  if (duplicatesRemoved > 0) {
    warnings.push(`Removed ${duplicatesRemoved} duplicate discovered requirement(s).`);
  }

  const dedupedList = Array.from(dedupedByKey.values());

  // 3. Assign stable sequential IDs and build old->new ID map.
  const idMap = new Map<string, string>();
  const requirementsWithStableIds: DiscoveredRequirement[] = dedupedList.map((item, index) => {
    const stableId = `REQ-${String(index + 1).padStart(3, '0')}`;
    idMap.set(item.id, stableId);
    return {
      ...item,
      id: stableId,
    };
  });

  const remapId = (oldId: string): string | null => {
    const canonicalOld = oldIdToKeptOldId.get(oldId) ?? oldId;
    return idMap.get(canonicalOld) ?? null;
  };

  // 4. Validate dependencies & parentRequirementId (remove dangling IDs, self-loops, duplicates, cycles).
  const adj = new Map<string, string[]>();
  const discoveredRequirements: DiscoveredRequirement[] = requirementsWithStableIds.map((item) => {
    const validDeps: string[] = [];
    const seen = new Set<string>();

    for (const rawDepId of item.dependencies) {
      const targetId = remapId(rawDepId);
      if (!targetId || targetId === item.id || seen.has(targetId)) {
        invalidDependenciesRemoved += 1;
        continue;
      }

      if (hasPath(adj, targetId, item.id)) {
        circularDependenciesRemoved += 1;
        continue;
      }

      seen.add(targetId);
      validDeps.push(targetId);
      const currentEdges = adj.get(item.id) ?? [];
      currentEdges.push(targetId);
      adj.set(item.id, currentEdges);
    }

    const remappedParent =
      item.parentRequirementId !== undefined && item.parentRequirementId !== null
        ? (() => {
            const p = remapId(item.parentRequirementId);
            return p && p !== item.id ? p : null;
          })()
        : item.parentRequirementId;

    return {
      ...item,
      dependencies: validDeps,
      ...(remappedParent !== undefined ? { parentRequirementId: remappedParent } : {}),
    };
  });

  if (circularDependenciesRemoved > 0) {
    warnings.push(
      `Removed ${circularDependenciesRemoved} circular requirement dependency link(s).`,
    );
  }

  // 5. Remap & deduplicate dependency insights against valid stable IDs.
  const seenInsights = new Set<string>();
  const dependencyInsights: DependencyInsight[] = [];
  for (const insight of raw.dependencyInsights) {
    const fromId = remapId(insight.fromId);
    const toId = remapId(insight.toId);
    if (!fromId || !toId || fromId === toId) {
      continue;
    }
    const edgeKey = `${fromId}->${toId}:${insight.relationshipType ?? 'unspecified'}`;
    if (seenInsights.has(edgeKey)) {
      continue;
    }
    seenInsights.add(edgeKey);
    dependencyInsights.push({
      fromId,
      toId,
      relationship: normalizeText(insight.relationship),
      ...(insight.relationshipType ? { relationshipType: insight.relationshipType } : {}),
      isSuggested: insight.isSuggested,
    });
  }

  // 6. Clean projectScope and enforce consistency with final normalized requirements.
  // An item must never be shown as "explicitly included" if its matching requirement
  // ended up downgraded to "missing" or has no verified explicit basis.
  let projectScope: ProjectScopeSummary | undefined;
  if (raw.projectScope) {
    const missingOrUnverifiedKeys = discoveredRequirements
      .filter((req) => req.status === 'missing')
      .map((req) => normalizeTitleKey(req.title))
      .filter((key) => key.length >= 3);

    const verifiedExplicitKeys = discoveredRequirements
      .filter((req) => req.status === 'confirmed' || req.status === 'unclear')
      .map((req) => normalizeTitleKey(req.title))
      .filter((key) => key.length >= 3);

    const reconciledIncluded: string[] = [];
    const movedToNotSpecified: string[] = [];

    for (const rawEntry of Array.from(
      new Set(raw.projectScope.explicitlyIncluded.map(normalizeText).filter(Boolean)),
    )) {
      const entryKey = normalizeTitleKey(rawEntry);
      const matchesMissing = missingOrUnverifiedKeys.some(
        (key) => entryKey === key || entryKey.includes(key) || key.includes(entryKey),
      );
      const matchesVerified = verifiedExplicitKeys.some(
        (key) => entryKey === key || entryKey.includes(key) || key.includes(entryKey),
      );

      if (matchesMissing && !matchesVerified) {
        movedToNotSpecified.push(rawEntry);
        warnings.push(
          `Scope item "${rawEntry}" was moved out of "Explicitly Included" because its matching requirement is classified as "missing" after evidence verification.`,
        );
      } else {
        reconciledIncluded.push(rawEntry);
      }
    }

    const combinedNotSpecified = Array.from(
      new Set([
        ...raw.projectScope.potentiallyOutOfScope.map(normalizeText).filter(Boolean),
        ...movedToNotSpecified,
      ]),
    );

    projectScope = {
      problemStatement: normalizeText(raw.projectScope.problemStatement),
      expectedOutcome: normalizeText(raw.projectScope.expectedOutcome),
      targetUsersSummary: normalizeText(raw.projectScope.targetUsersSummary),
      coreActivities: Array.from(
        new Set(raw.projectScope.coreActivities.map(normalizeText).filter(Boolean)),
      ),
      explicitlyIncluded: reconciledIncluded,
      potentiallyOutOfScope: combinedNotSpecified,
    };
  }

  // 7. Clean importantDecisions list.
  const importantDecisions = Array.from(
    new Set(raw.importantDecisions.map(normalizeText).filter((d) => d.length > 0)),
  );

  // 8. Normalize optional missingInformation[].
  let missingInformation: MissingInformationItem[] | undefined;
  if (raw.missingInformation !== undefined) {
    missingInformation = raw.missingInformation.map((item, idx) => ({
      ...item,
      id: `MIS-${String(idx + 1).padStart(3, '0')}`,
      topic: normalizeText(item.topic),
      whyItMatters: normalizeText(item.whyItMatters),
      implementationImpact: normalizeText(item.implementationImpact),
      clarificationQuestion: normalizeText(item.clarificationQuestion),
    }));
  }

  // 9. Deterministically verify optional ambiguities[] originalStatement quotes.
  let ambiguities: RequirementAmbiguity[] | undefined;
  if (raw.ambiguities !== undefined) {
    ambiguities = raw.ambiguities.map((item, idx) => {
      const statementMatch = findQuoteInText(originalRequest, item.originalStatement);
      if (!statementMatch) {
        unverifiedEvidenceDowngrades += 1;
        warnings.push(
          `Ambiguity statement "${normalizeText(item.originalStatement)}" could not be verified verbatim in the original request.`,
        );
      }
      return {
        ...item,
        id: `AMB-${String(idx + 1).padStart(3, '0')}`,
        originalStatement: statementMatch
          ? statementMatch.exactQuote
          : normalizeText(item.originalStatement),
        statementVerified: Boolean(statementMatch),
        problemExplanation: normalizeText(item.problemExplanation),
        possibleInterpretations: Array.from(
          new Set(item.possibleInterpretations.map(normalizeText).filter(Boolean)),
        ),
        clarificationQuestion: normalizeText(item.clarificationQuestion),
      };
    });
  }

  // 10. Deterministically verify optional contradictions[] evidence quotes.
  let contradictions: RequirementContradiction[] | undefined;
  if (raw.contradictions !== undefined) {
    contradictions = raw.contradictions.map((item, idx) => {
      const title = normalizeText(item.title);
      const verifiedQuotes: string[] = [];
      for (const rawQuote of item.evidenceQuotes) {
        const match = findQuoteInText(originalRequest, rawQuote);
        if (match) {
          verifiedQuotes.push(match.exactQuote);
        } else {
          unverifiedEvidenceDowngrades += 1;
          warnings.push(
            `Contradiction "${title}" included an unverified quote that was stripped.`,
          );
        }
      }
      return {
        ...item,
        id: `CON-${String(idx + 1).padStart(3, '0')}`,
        title,
        description: normalizeText(item.description),
        evidenceQuotes: Array.from(new Set(verifiedQuotes)),
        resolutionNeeded: normalizeText(item.resolutionNeeded),
      };
    });
  }

  // 11. Deterministically verify optional risksAndConstraints[] evidence quotes.
  let risksAndConstraints: RiskOrConstraint[] | undefined;
  if (raw.risksAndConstraints !== undefined) {
    risksAndConstraints = raw.risksAndConstraints.map((item, idx) => {
      const title = normalizeText(item.title);
      const description = normalizeText(item.description);
      const mitigationSuggestion = item.mitigationSuggestion
        ? normalizeText(item.mitigationSuggestion)
        : null;

      if (item.evidence === null) {
        return {
          ...item,
          id: `RSK-${String(idx + 1).padStart(3, '0')}`,
          title,
          description,
          basis: item.basis === 'explicit' ? 'inferred' : item.basis,
          evidence: null,
          mitigationSuggestion,
        };
      }

      const match = findQuoteInText(originalRequest, item.evidence.quote);
      if (!match) {
        unverifiedEvidenceDowngrades += 1;
        warnings.push(
          `${item.kind === 'risk' ? 'Risk' : 'Constraint'} "${title}" had an unverified quote and was downgraded to "inferred" with no evidence.`,
        );
        return {
          ...item,
          id: `RSK-${String(idx + 1).padStart(3, '0')}`,
          title,
          description,
          basis: 'inferred',
          evidence: null,
          mitigationSuggestion,
        };
      }

      return {
        ...item,
        id: `RSK-${String(idx + 1).padStart(3, '0')}`,
        title,
        description,
        evidence: {
          quote: match.exactQuote,
          source: 'original_request',
        },
        mitigationSuggestion,
      };
    });
  }

  // 12. Compute summary statistics strictly from actual normalized array lengths.
  let confirmed = 0;
  let unclear = 0;
  let inferred = 0;
  let missing = 0;
  for (const req of discoveredRequirements) {
    if (req.status === 'confirmed') confirmed += 1;
    else if (req.status === 'unclear') unclear += 1;
    else if (req.status === 'inferred') inferred += 1;
    else missing += 1;
  }

  return {
    ...(projectScope !== undefined ? { projectScope } : {}),
    discoveredRequirements,
    discoverySummary: {
      totalRequirements: discoveredRequirements.length,
      confirmed,
      unclear,
      inferred,
      missing,
      ambiguities: ambiguities?.length ?? 0,
      contradictions: contradictions?.length ?? 0,
      missingInformation: missingInformation?.length ?? 0,
    },
    importantDecisions,
    ...(missingInformation !== undefined ? { missingInformation } : {}),
    ...(ambiguities !== undefined ? { ambiguities } : {}),
    dependencyInsights,
    ...(contradictions !== undefined ? { contradictions } : {}),
    ...(risksAndConstraints !== undefined ? { risksAndConstraints } : {}),
    discoveryWarnings: warnings,
    unverifiedEvidenceDowngrades,
    duplicatesRemoved,
    invalidDependenciesRemoved,
    circularDependenciesRemoved,
  };
}
