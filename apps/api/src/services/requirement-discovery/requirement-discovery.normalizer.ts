import { findQuoteInText } from '@briefready/shared-utils';
import type {
  DependencyInsight,
  DiscoveredRequirement,
  DiscoveryStatus,
  DiscoverySummary,
  RawRequirementDiscoveryOutput,
  RequirementContradiction,
  RiskOrConstraint,
} from './requirement-discovery.types.js';

const STATUS_RANK: Record<DiscoveryStatus, number> = {
  confirmed: 3,
  unclear: 2,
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
  discoveredRequirements: DiscoveredRequirement[];
  discoverySummary: DiscoverySummary;
  importantDecisions: string[];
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

  // 1. Validate evidence verbatim & normalize fields.
  const verifiedItems: DiscoveredRequirement[] = raw.discoveredRequirements.map((item) => {
    const title = normalizeText(item.title);
    const description = normalizeText(item.description);
    const category = normalizeText(item.category);
    const reasoning = normalizeText(item.reasoning);
    const suggestedApproach = item.suggestedApproach ? normalizeText(item.suggestedApproach) : null;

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
        basis: 'inferred',
        evidence: null,
      };
    }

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

  // 4. Validate dependencies (remove dangling IDs, self-loops, duplicates, and cycles).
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

      // If target already depends (directly or transitively) on item, adding item->target forms a cycle.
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

    return {
      ...item,
      dependencies: validDeps,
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
    const edgeKey = `${fromId}->${toId}`;
    if (seenInsights.has(edgeKey)) {
      continue;
    }
    seenInsights.add(edgeKey);
    dependencyInsights.push({
      fromId,
      toId,
      relationship: normalizeText(insight.relationship),
      isSuggested: insight.isSuggested,
    });
  }

  // 6. Clean importantDecisions list.
  const importantDecisions = Array.from(
    new Set(raw.importantDecisions.map(normalizeText).filter((d) => d.length > 0)),
  );

  // 7. Deterministically verify optional contradictions[] evidence quotes.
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

  // 8. Deterministically verify optional risksAndConstraints[] evidence quotes.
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

  // 9. Compute summary counts strictly from actual validated array lengths.
  let confirmed = 0;
  let unclear = 0;
  let missing = 0;
  for (const req of discoveredRequirements) {
    if (req.status === 'confirmed') confirmed += 1;
    else if (req.status === 'unclear') unclear += 1;
    else missing += 1;
  }

  return {
    discoveredRequirements,
    discoverySummary: {
      totalRequirements: discoveredRequirements.length,
      confirmed,
      unclear,
      missing,
    },
    importantDecisions,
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
