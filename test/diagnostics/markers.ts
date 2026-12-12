import type { DiagReport } from '@/diagnostics/schema';

/**
 * Strings a child's data could contain: bidi, zero-width and emoji nicknames, plain ASCII
 * nicknames (case variants, with a space) and a distinctive answer. None may appear anywhere in a
 * stored event or a report.
 */
export const MARKERS = ['Zo‮ë​', 'Ada⁦Lovelace', '🦊Fox🦊', 'Marker-Nick-77', 'ans=12345', 'Sam', 'sam', 'Ada Lovelace', '4817263'];

/** Short digit-only answers: checked against string values only (hex fingerprints may contain them). */
export const DIGIT_MARKERS = ['56', '4817263'];

const SKIP_KEYS = new Set(['fingerprint', 'firstSeen', 'lastSeen', 'generatedAt', 'build', 'schemaVersion']);

/** Every string value of a report or event, except fingerprints, times and build info. */
export function leafStrings(value: unknown, key = ''): string[] {
  if (SKIP_KEYS.has(key)) return [];
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap((v) => leafStrings(v));
  if (typeof value === 'object' && value !== null) return Object.entries(value).flatMap(([k, v]) => [...(k.length > 0 ? [k] : []), ...leafStrings(v, k)]);
  return [];
}

/** Asserts (by throwing) that nothing in `report` contains a marker; digit markers only in string values. */
export function findMarkers(report: DiagReport | object): string[] {
  const json = JSON.stringify(report);
  const hits = MARKERS.filter((m) => json.includes(m));
  const leaves = leafStrings(report);
  for (const d of DIGIT_MARKERS) if (leaves.some((l) => l.includes(d))) hits.push(d);
  return hits;
}
