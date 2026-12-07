// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C10: the shared nickname validator (A22, A42; docs/threat-assessment.md "Normalise
// nicknames"). Used by profile add/edit (§8.2), the profiles repository and restore validation
// (§7.5 check 3). Uniqueness ignoring case is the database's job (UNIQUE (nickname COLLATE
// NOCASE), §7.1), not this function's.

/** At most 16 user-perceived characters and 16 code points (A22, §7.1 length() CHECK). */
export const NICKNAME_MAX = 16;

export type NicknameError = 'empty' | 'too_long' | 'bad_chars';

export type NicknameResult = { ok: true; value: string } | { ok: false; reason: NicknameError };

/** Minimal shape of `Intl.Segmenter` used here (an injection seam for tests). */
export type GraphemeSegmenterCtor = new (
  locales?: string,
  options?: { granularity: 'grapheme' },
) => { segment(input: string): Iterable<unknown> };

/**
 * C0 controls (U+0000–U+001F), DEL and C1 controls (U+007F–U+009F), bidi controls
 * (U+202A–U+202E, U+2066–U+2069) and zero-width characters (U+200B–U+200D, U+FEFF).
 */
const BAD_RANGES: readonly (readonly [number, number])[] = [
  [0x0000, 0x001f], // C0 controls
  [0x007f, 0x009f], // DEL and C1 controls
  [0x200b, 0x200d], // zero-width space, non-joiner, joiner
  [0x202a, 0x202e], // bidi embeddings and overrides
  [0x2066, 0x2069], // bidi isolates
  [0xfeff, 0xfeff], // zero-width no-break space (BOM)
];

function hasBadChars(value: string): boolean {
  for (const ch of value) {
    const cp = ch.codePointAt(0) ?? 0;
    if (BAD_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi)) return true;
  }
  return false;
}

function defaultSegmenter(): GraphemeSegmenterCtor | null {
  const intl = (globalThis as { Intl?: { Segmenter?: GraphemeSegmenterCtor } }).Intl;
  return intl?.Segmenter ?? null;
}

/** User-perceived characters: grapheme clusters when Intl.Segmenter exists, else code points. */
export function countPerceived(value: string, segmenter: GraphemeSegmenterCtor | null = defaultSegmenter()): number {
  if (!segmenter) return Array.from(value).length;
  return Array.from(new segmenter(undefined, { granularity: 'grapheme' }).segment(value)).length;
}

/**
 * Validates a nickname: NFC-normalise, reject control, bidi and zero-width characters, trim,
 * then require 1–16 user-perceived characters and at most 16 code points (so the SQL
 * `length(nickname) BETWEEN 1 AND 16` CHECK can never fail on a validated value).
 * `segmenter` is a test seam; production uses `Intl.Segmenter` when the runtime has it.
 */
export function validateNickname(
  input: string,
  segmenter: GraphemeSegmenterCtor | null = defaultSegmenter(),
): NicknameResult {
  const normalised = input.normalize('NFC');
  if (hasBadChars(normalised)) return { ok: false, reason: 'bad_chars' };
  const value = normalised.trim();
  if (value.length === 0) return { ok: false, reason: 'empty' };
  if (Array.from(value).length > NICKNAME_MAX) return { ok: false, reason: 'too_long' };
  if (countPerceived(value, segmenter) > NICKNAME_MAX) return { ok: false, reason: 'too_long' };
  return { ok: true, value };
}
