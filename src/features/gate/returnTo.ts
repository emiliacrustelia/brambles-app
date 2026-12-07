// returnTo allowlist (A40): `/parent` and its children only; anything else falls back.
export const RETURN_TO_FALLBACK = '/parent';

export function validateReturnTo(input: unknown): string {
  if (typeof input !== 'string') return RETURN_TO_FALLBACK;
  if (input !== '/parent' && !input.startsWith('/parent/')) return RETURN_TO_FALLBACK;
  if (input.includes('..') || input.includes('\\') || input.includes('//') || input.includes(':')) {
    return RETURN_TO_FALLBACK;
  }
  if (/[\u0000-\u001f\u007f\s]/.test(input)) return RETURN_TO_FALLBACK;
  if (/%2e|%2f|%5c/i.test(input)) return RETURN_TO_FALLBACK;
  return input;
}
