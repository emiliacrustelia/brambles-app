// Contract C10 (A22, A42): nickname validation. Invisible characters are built with
// String.fromCodePoint so the source stays plain ASCII.
import * as fc from 'fast-check';
import { NICKNAME_MAX, countPerceived, validateNickname, type GraphemeSegmenterCtor } from './nickname';

const cp = (...points: number[]) => String.fromCodePoint(...points);
const intlSegmenter = (Intl as unknown as { Segmenter?: GraphemeSegmenterCtor }).Segmenter ?? null;
const PATHS: [string, GraphemeSegmenterCtor | null][] = [
  ['Intl.Segmenter', intlSegmenter],
  ['code-point fallback', null],
];

const BAD_POINTS = [
  0x00, 0x09, 0x0a, 0x0d, 0x1f, 0x7f, 0x80, 0x85, 0x9f, // C0, DEL, C1
  0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, // bidi
  0x200b, 0x200c, 0x200d, 0xfeff, // zero-width
];

describe('validateNickname', () => {
  it('has Intl.Segmenter in the test runtime (so both paths really run)', () => {
    expect(intlSegmenter).not.toBeNull();
  });

  describe.each(PATHS)('with %s', (_name, seg) => {
    it('accepts and trims ordinary nicknames', () => {
      expect(validateNickname('Maya', seg)).toEqual({ ok: true, value: 'Maya' });
      expect(validateNickname('  Sam  ', seg)).toEqual({ ok: true, value: 'Sam' });
      expect(validateNickname('Zoë', seg)).toEqual({ ok: true, value: 'Zoë' });
    });

    it('rejects empty and whitespace-only input', () => {
      expect(validateNickname('', seg)).toEqual({ ok: false, reason: 'empty' });
      expect(validateNickname('    ', seg)).toEqual({ ok: false, reason: 'empty' });
    });

    it('allows 16 characters and rejects 17', () => {
      expect(validateNickname('a'.repeat(16), seg)).toEqual({ ok: true, value: 'a'.repeat(16) });
      expect(validateNickname('a'.repeat(17), seg)).toEqual({ ok: false, reason: 'too_long' });
    });

    it.each(BAD_POINTS)('rejects U+%s anywhere', (p) => {
      expect(validateNickname(`Ma${cp(p)}ya`, seg)).toEqual({ ok: false, reason: 'bad_chars' });
      expect(validateNickname(`${cp(p)}Maya`, seg)).toEqual({ ok: false, reason: 'bad_chars' });
    });

    it('rejects a bidi override that would reverse the name', () => {
      expect(validateNickname(`${cp(0x202e)}ayaM`, seg).ok).toBe(false);
    });

    it('accepts single-code-point emoji and counts them as one', () => {
      expect(validateNickname(`Maya ${cp(0x1f600)}`, seg)).toEqual({ ok: true, value: `Maya ${cp(0x1f600)}` });
      expect(validateNickname(cp(0x1f600).repeat(16), seg).ok).toBe(true);
      expect(validateNickname(cp(0x1f600).repeat(17), seg)).toEqual({ ok: false, reason: 'too_long' });
    });

    it('rejects ZWJ emoji sequences (U+200D is a zero-width character)', () => {
      const family = cp(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467);
      expect(validateNickname(family, seg)).toEqual({ ok: false, reason: 'bad_chars' });
    });

    it('caps code points at 16 even when graphemes are fewer (SQL length() CHECK)', () => {
      // 9 flags = 9 graphemes but 18 code points.
      const flags = cp(0x1f1ec, 0x1f1e7).repeat(9);
      expect(validateNickname(flags, seg)).toEqual({ ok: false, reason: 'too_long' });
      // 8 flags = 16 code points: fine.
      expect(validateNickname(cp(0x1f1ec, 0x1f1e7).repeat(8), seg).ok).toBe(true);
    });

    it('NFC-normalises, so a decomposed accent counts once', () => {
      const decomposed = 'Zoe' + cp(0x0308); // e + combining diaeresis
      const r = validateNickname(decomposed, seg);
      expect(r).toEqual({ ok: true, value: 'Zo' + cp(0x00eb) });
      expect(validateNickname('e' + cp(0x0301) + 'a'.repeat(15), seg).ok).toBe(true);
    });
  });

  it('counts graphemes with the segmenter and code points without it', () => {
    const accented = 'a' + cp(0x0301, 0x0302); // not NFC-composable into one code point
    if (intlSegmenter) expect(countPerceived(accented, intlSegmenter)).toBe(1);
    expect(countPerceived(accented, null)).toBe(3);
  });

  it('applies the grapheme rule through the injected segmenter', () => {
    const counting: GraphemeSegmenterCtor = class {
      segment(input: string) {
        return Array.from(input).concat(Array.from(input)); // pretends every name is twice as long
      }
    };
    expect(validateNickname('a'.repeat(9), counting)).toEqual({ ok: false, reason: 'too_long' });
    expect(validateNickname('a'.repeat(8), counting).ok).toBe(true);
    const s = 'a' + cp(0x0301, 0x0302) + 'b'.repeat(13); // 16 code points, 14 graphemes
    expect(validateNickname(s, intlSegmenter).ok).toBe(true);
    expect(validateNickname(s, null).ok).toBe(true);
  });

  describe('properties', () => {
    const anyString = fc.string({ unit: 'binary', maxLength: 40 });

    it.each(PATHS)('a valid result is trimmed, NFC, free of bad characters and fits the SQL CHECK (%s)', (_n, seg) => {
      fc.assert(
        fc.property(anyString, (s) => {
          const r = validateNickname(s, seg);
          if (!r.ok) return;
          const points = Array.from(r.value);
          expect(points.length).toBeGreaterThanOrEqual(1);
          expect(points.length).toBeLessThanOrEqual(NICKNAME_MAX);
          expect(r.value).toBe(r.value.trim());
          expect(r.value).toBe(r.value.normalize('NFC'));
          for (const ch of points) expect(BAD_POINTS.includes(ch.codePointAt(0)!)).toBe(false);
          expect(validateNickname(r.value, seg)).toEqual(r);
        }),
      );
    });

    it('any string containing a bad character is rejected as bad_chars', () => {
      fc.assert(
        fc.property(fc.string({ maxLength: 10 }), fc.constantFrom(...BAD_POINTS), fc.string({ maxLength: 10 }), (a, p, b) => {
          expect(validateNickname(a + cp(p) + b)).toEqual({ ok: false, reason: 'bad_chars' });
        }),
      );
    });

    it('short printable ASCII names are accepted unchanged after trimming', () => {
      fc.assert(
        fc.property(fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9 ]{0,14}[A-Za-z0-9]$/), (s) => {
          expect(validateNickname(s)).toEqual({ ok: true, value: s });
        }),
      );
    });
  });
});
