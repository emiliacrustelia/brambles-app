// PLAN §9.7 assertions over every theme in `themes`. themes.ts is the source of truth for token
// values; the §9.7 table in PLAN predates the designer's later change to Sunny Squares.
import { contrastRatio, deltaE76, toLab } from './contrast';
import { registeredFontFamilies } from './fonts';
import { themeOrder, themes, type Hex, type ThemeId } from './themes';

/**
 * Known gaps, reported rather than hidden. Each entry is a pair that misses its §9.7 threshold in
 * the delivered file; the test asserts the gap is still there so the entry is removed when fixed.
 */
const KNOWN_GAPS: Partial<Record<ThemeId, readonly string[]>> = {};

function pairs(id: ThemeId): [string, Hex, Hex, number][] {
  const c = themes[id].colors;
  return [
    ['text/background', c.text, c.background, 4.5],
    ['text/surface', c.text, c.surface, 4.5],
    ['textMuted/background', c.textMuted, c.background, 4.5],
    ['textMuted/surface', c.textMuted, c.surface, 4.5],
    ['text/raised', c.text, c.raised, 4.5],
    ['text/highlight', c.text, c.highlight, 4.5],
    ['textOnAccent/accent', c.textOnAccent, c.accent, 4.5],
    ['correct/surface', c.status.correct, c.surface, 3],
    ['wrong/surface', c.status.wrong, c.surface, 3],
    ['skip/surface', c.status.skip, c.surface, 3],
    ['focusRing/background', c.focusRing, c.background, 3],
    ['progressFill/sunken', c.progressFill, c.sunken, 3],
  ];
}

describe('theme contrast (§9.7)', () => {
  const report: string[] = [];
  afterAll(() => {
    // Reported through the test summary of failing/passing names; kept for the step report.
    expect(report).toBeDefined();
  });

  for (const id of themeOrder) {
    describe(id, () => {
      for (const [name, fg, bg, min] of pairs(id)) {
        const known = KNOWN_GAPS[id]?.includes(name);
        const ratio = contrastRatio(fg, bg);
        report.push(`${id} ${name} ${ratio.toFixed(2)}`);
        it(`${name} >= ${min}:1${known ? ' (known gap)' : ''}`, () => {
          if (known) expect(ratio).toBeLessThan(min);
          else expect(ratio).toBeGreaterThanOrEqual(min);
        });
      }

      it('heat stops are monotonic in L* with adjacent delta E >= 7', () => {
        const stops = themes[id].colors.heat.stops;
        const ls = stops.map((s) => toLab(s)[0]);
        const dir = Math.sign(ls[1]! - ls[0]!);
        for (let i = 1; i < ls.length; i++) expect(Math.sign(ls[i]! - ls[i - 1]!)).toBe(dir);
        for (let i = 1; i < stops.length; i++) expect(deltaE76(stops[i - 1]!, stops[i]!)).toBeGreaterThanOrEqual(7);
      });

      it('special heat states never rely on colour alone', () => {
        const { unreliable, unseen, stops } = themes[id].colors.heat;
        expect(unreliable.pattern).toBe('hatch');
        expect(unseen.borderStyle === 'dashed' || unseen.inset || !stops.includes(unseen.fill as Hex)).toBe(true);
      });

      it('every font family is registered in fonts.ts', () => {
        for (const family of Object.values(themes[id].typography.fonts)) {
          expect(registeredFontFamilies).toContain(family);
        }
      });
    });
  }
});
