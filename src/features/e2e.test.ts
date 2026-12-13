// The E2E switches (§14.3, i4-03): fixed seed and fixed gate numbers exist only with the flag.
import { E2E_CHALLENGE_VALUES, generateChallenge } from './gate/challenge';
import { E2E_SEED, defaultSeed } from './setup/saveAndStart';

const mockRandomValues = jest.fn((a: Uint32Array) => {
  a[0] = 123456;
  return a;
});
jest.mock('expo-crypto', () => ({ getRandomValues: (a: Uint32Array) => mockRandomValues(a) }));

describe('E2E fixed seed', () => {
  it('is off by default and when the flag is not set', () => {
    expect(process.env.EXPO_PUBLIC_E2E).not.toBe('1');
    expect(defaultSeed()).toBe(123456);
    expect(defaultSeed(false)).toBe(123456);
  });
  it('is fixed with the flag', () => {
    expect(defaultSeed(true)).toBe(E2E_SEED);
    expect(defaultSeed(true)).toBe(defaultSeed(true));
  });
});

describe('E2E fixed gate numbers', () => {
  it('are off by default: values come from the random source', () => {
    const c = generateChallenge('gate', () => 0);
    expect(c.value).toBe(1000);
    // 123456 from the mocked crypto source: 1000 + (123456 mod 9000) = 1000 + 6456
    expect(generateChallenge('gate').value).toBe(7456);
    expect(generateChallenge('gate').value).not.toBe(E2E_CHALLENGE_VALUES.gate);
  });
  it('are fixed and in range with the flag', () => {
    const g = generateChallenge('gate', undefined, true);
    const s = generateChallenge('stepUp', undefined, true);
    expect(g.value).toBe(4821);
    expect(g.value).toBeGreaterThanOrEqual(1000);
    expect(g.value).toBeLessThanOrEqual(9999);
    expect(s.value).toBe(482160);
    expect(s.value).toBeGreaterThanOrEqual(100_000);
    expect(s.value).toBeLessThanOrEqual(999_999);
  });
  it('an injected random source still wins, so unit tests stay deterministic', () => {
    expect(generateChallenge('gate', () => 0, true).value).toBe(1000);
  });
});
