import { generateChallenge, freshChallenge, isCorrect } from './challenge';
import { numberToWords } from './numberWords';
import { RETURN_TO_FALLBACK, validateReturnTo } from './returnTo';
import { parseStepUp } from './StepUpChallenge';

describe('numberToWords', () => {
  it.each([
    [4612, 'four thousand six hundred twelve'],
    [1000, 'one thousand'],
    [9999, 'nine thousand nine hundred ninety-nine'],
    [123456, 'one hundred twenty-three thousand four hundred fifty-six'],
    [100000, 'one hundred thousand'],
    [0, 'zero'],
  ])('%i', (n, words) => expect(numberToWords(n)).toBe(words));

  it('rejects out of range', () => {
    expect(() => numberToWords(1_000_000)).toThrow(RangeError);
  });
});

describe('challenge', () => {
  it('gate numbers are 1,000-9,999 and step-up numbers have six digits', () => {
    expect(generateChallenge('gate', () => 0).value).toBe(1000);
    expect(generateChallenge('gate', () => 0.999999).value).toBe(9999);
    expect(generateChallenge('stepUp', () => 0).value).toBe(100000);
    expect(generateChallenge('stepUp', () => 0.9999999).value).toBe(999999);
    for (let i = 0; i < 50; i++) expect(String(generateChallenge('stepUp').value)).toHaveLength(6);
  });

  it('a fresh challenge differs from the previous one', () => {
    const seq = [0.5, 0.5, 0.1];
    let i = 0;
    const prev = generateChallenge('gate', () => 0.5);
    const next = freshChallenge('gate', prev, () => seq[Math.min(i++, 2)]);
    expect(next.value).not.toBe(prev.value);
  });

  it('checks the typed digits', () => {
    const c = generateChallenge('gate', () => 0);
    expect(isCorrect(c, '1000')).toBe(true);
    expect(isCorrect(c, '100')).toBe(false);
  });
});

describe('returnTo allowlist (A40)', () => {
  it.each(['/parent', '/parent/settings', '/parent/setup/3', '/parent/profiles/new'])('accepts %s', (p) => {
    expect(validateReturnTo(p)).toBe(p);
  });

  it.each([
    '//evil.example',
    'http://evil.example',
    'https://evil.example/parent',
    '/gate',
    '/play/1',
    '/parent/../play/1',
    '/parent/..%2Fplay',
    '/parentx',
    '/parent//x',
    '\\parent',
    '',
    undefined,
    42,
  ])('rejects %p', (p) => {
    expect(validateReturnTo(p)).toBe(RETURN_TO_FALLBACK);
  });
});

describe('parseStepUp', () => {
  it('accepts the five actions only', () => {
    expect(parseStepUp('export')).toBe('export');
    expect(parseStepUp('delete_all')).toBe('delete_all');
    expect(parseStepUp('anything')).toBeNull();
    expect(parseStepUp(undefined)).toBeNull();
  });
});
