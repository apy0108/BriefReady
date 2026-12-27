import { PROJECT_REQUEST_MAX_LENGTH, PROJECT_REQUEST_MIN_LENGTH } from '@briefready/schemas';

export const MIN_REQUEST_LENGTH = PROJECT_REQUEST_MIN_LENGTH;
export const MAX_REQUEST_LENGTH = PROJECT_REQUEST_MAX_LENGTH;

export interface RequestValidationResult {
  valid: boolean;
  error: string | null;
  trimmedLength: number;
}

export function validateProjectRequest(rawText: string): RequestValidationResult {
  const trimmed = rawText.trim();
  const trimmedLength = trimmed.length;

  if (trimmedLength === 0) {
    return {
      valid: false,
      error: 'Please paste a client project request before running analysis.',
      trimmedLength,
    };
  }

  if (trimmedLength < MIN_REQUEST_LENGTH) {
    return {
      valid: false,
      error: `Please provide at least ${MIN_REQUEST_LENGTH} characters so there is enough context to analyze.`,
      trimmedLength,
    };
  }

  if (rawText.length > MAX_REQUEST_LENGTH) {
    return {
      valid: false,
      error: `Request exceeds the maximum length of ${MAX_REQUEST_LENGTH.toLocaleString()} characters.`,
      trimmedLength,
    };
  }

  return {
    valid: true,
    error: null,
    trimmedLength,
  };
}
