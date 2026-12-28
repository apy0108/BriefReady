export const DEFAULT_PROJECT_BRIEF_ESSENTIAL_MAX_TOKENS = 8_192;
export const DEFAULT_PROJECT_BRIEF_DEEP_MAX_TOKENS = 12_288;

export const BRIEF_SECTION_COUNT = 14;

export const NON_FUNCTIONAL_REQUIREMENT_TYPES = new Set<string>([
  'non_functional',
  'technical',
  'security_privacy',
  'performance_scalability',
  'operational',
  'constraint',
  'responsibility',
]);

export const DEFAULT_TECHNICAL_AREAS = [
  'Technology Stack',
  'Hosting & Deployment',
  'Database & Storage',
  'Authentication & Security',
] as const;

export const IMPLEMENTATION_PLAN_NOTE =
  'Implementation stages reflect verified dependency order from Phase 7. No calendar dates, deadlines, or effort-hour estimates are invented without explicit client input.';

export const DEPENDENCIES_NOTE =
  'Explicit dependencies originate from stated relationships; suggested dependencies require team and client confirmation before implementation begins.';
