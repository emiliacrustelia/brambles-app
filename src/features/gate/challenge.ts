// Gate challenges (A15, A39): a random number shown in words, never arithmetic.
import * as Crypto from 'expo-crypto';
import { numberToWords } from './numberWords';

export type ChallengeKind = 'gate' | 'stepUp';

export interface Challenge {
  readonly kind: ChallengeKind;
  readonly value: number;
  readonly words: string;
}

const RANGES: Record<ChallengeKind, readonly [number, number]> = {
  gate: [1000, 9999],
  stepUp: [100_000, 999_999],
};

/** Fixed challenge values in an E2E build (EXPO_PUBLIC_E2E=1, §14.3) so flows can type them. */
export const E2E_CHALLENGE_VALUES: Record<ChallengeKind, number> = { gate: 4821, stepUp: 482160 };

/** Uniform integer in [lo, hi] from expo-crypto, by rejection sampling (no modulo bias). */
export function cryptoInt(lo: number, hi: number): number {
  const n = hi - lo + 1;
  const limit = Math.floor(2 ** 32 / n) * n;
  const buf = new Uint32Array(1);
  for (;;) {
    const x = Crypto.getRandomValues(buf)[0];
    if (x < limit) return lo + (x % n);
  }
}

/** `random` returns [0, 1) and is an injection seam for tests; production uses expo-crypto. */
export function generateChallenge(
  kind: ChallengeKind,
  random?: () => number,
  e2e: boolean = process.env.EXPO_PUBLIC_E2E === '1',
): Challenge {
  if (e2e && !random) {
    const fixed = E2E_CHALLENGE_VALUES[kind];
    return { kind, value: fixed, words: numberToWords(fixed) };
  }
  const [lo, hi] = RANGES[kind];
  const value = random ? Math.min(hi, lo + Math.floor(random() * (hi - lo + 1))) : cryptoInt(lo, hi);
  return { kind, value, words: numberToWords(value) };
}

/** A fresh challenge that differs from `previous`. */
export function freshChallenge(
  kind: ChallengeKind,
  previous: Challenge | null,
  random?: () => number,
): Challenge {
  let next = generateChallenge(kind, random);
  for (let i = 0; i < 5 && previous && next.value === previous.value; i++) next = generateChallenge(kind, random);
  return next;
}

export function isCorrect(challenge: Challenge, entry: string): boolean {
  return entry === String(challenge.value);
}
