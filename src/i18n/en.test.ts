// Scores in sentences use a true minus sign (U+2212), never a hyphen (PLAN §2.6, §10.2).
import { en } from './en';

describe('signed scores in strings', () => {
  it('record badges, best labels and the Versus line use "−"', () => {
    expect(en.results.recordNew(-6)).toBe('New record · Best was −6');
    expect(en.results.recordNone(-2)).toBe('Best is −2');
    expect(en.childHome.best(-6)).toBe('Best −6');
    expect(en.setup.bestForSetup(-1)).toBe('Best for this setup: −1');
    expect(en.results.versusLine(-3, 12, 'Computer', 'loss')).toBe('You −3 · Computer 12 · Computer got more points this time');
  });

  it('zero and positive scores are unchanged', () => {
    expect(en.results.recordNew(0)).toBe('New record · Best was 0');
    expect(en.childHome.best(41)).toBe('Best 41');
    expect(en.childHome.best(null)).toBe('Best —');
  });
});

// A39 and C8 v6: iOS may purge the undo snapshot early, so no text may promise a full 24 hours.
describe('undo wording', () => {
  const texts: string[] = [];
  const collect = (v: unknown): void => {
    if (typeof v === 'string') texts.push(v);
    else if (typeof v === 'function') {
      const out = (v as (...a: unknown[]) => unknown)('Sam', 2, 1);
      if (typeof out === 'string') texts.push(out);
    } else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  };
  collect(en);

  it('says "up to 24 hours" wherever it mentions 24 hours', () => {
    const mentions = texts.filter((t) => /24 hours/.test(t));
    expect(mentions.length).toBeGreaterThanOrEqual(8);
    expect(mentions.filter((t) => !/up to 24 hours/.test(t))).toEqual([]);
  });
});
