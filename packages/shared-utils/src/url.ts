/**
 * Removes trailing slashes from a base URL so endpoint paths join predictably.
 */
export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

/**
 * Parses a comma-separated CORS origin string into normalized unique origins.
 */
export function parseAllowedOrigins(rawOrigins?: string): string[] {
  if (!rawOrigins) {
    return [];
  }

  const normalized = rawOrigins
    .split(',')
    .map((origin) => normalizeBaseUrl(origin))
    .filter((origin) => origin.length > 0);

  return Array.from(new Set(normalized));
}
