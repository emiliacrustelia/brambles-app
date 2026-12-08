// Profile shapes draw as plain glyphs in the theme's text colour (device test row 8 finding:
// Android drew ♥ as a red colour emoji). Characters with an emoji form carry U+FE0E, the text
// variation selector, so every platform uses the text presentation.
import { GLYPH_CHAR, GLYPH_KEYS } from './palette';

/** Code points in this set that Unicode gives an emoji presentation (Emoji=Yes in emoji-data). */
const HAS_EMOJI_FORM = new Set([0x2665]);

describe('profile glyphs', () => {
  it('every shape has a glyph', () => {
    for (const k of GLYPH_KEYS) expect(GLYPH_CHAR[k]).toBeTruthy();
  });

  it('a glyph with an emoji form asks for the text presentation (no red heart)', () => {
    expect(GLYPH_CHAR.heart).toBe('♥︎');
    for (const k of GLYPH_KEYS) {
      const base = GLYPH_CHAR[k].codePointAt(0) as number;
      if (HAS_EMOJI_FORM.has(base)) expect(GLYPH_CHAR[k].endsWith('︎')).toBe(true);
    }
  });
});
