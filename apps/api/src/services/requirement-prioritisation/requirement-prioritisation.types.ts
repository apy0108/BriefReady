import type { RequirementPriority } from '@briefready/shared-types';

/**
 * Centralized, configurable prioritisation weights (sum = 1.00).
 * Decision-support estimates only — never objective measurements.
 */
export const PRIORITY_WEIGHTS = {
  businessValue: 0.35,
  userImpact: 0.3,
  risk: 0.2,
  urgency: 0.15,
} as const;

/**
 * Centralized, configurable priority thresholds mapped from weighted [1.00, 5.00] score.
 */
export const PRIORITY_THRESHOLDS = {
  critical: 4.5,
  high: 3.75,
  medium: 2.75,
  low: 1.75,
} as const;

export const PRIORITY_RANK: Record<RequirementPriority, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  deferred: 1,
};

export function mapScoreToPriority(score: number | null): RequirementPriority {
  if (score === null) return 'medium';
  if (score >= PRIORITY_THRESHOLDS.critical) return 'critical';
  if (score >= PRIORITY_THRESHOLDS.high) return 'high';
  if (score >= PRIORITY_THRESHOLDS.medium) return 'medium';
  if (score >= PRIORITY_THRESHOLDS.low) return 'low';
  return 'deferred';
}
