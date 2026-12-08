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
