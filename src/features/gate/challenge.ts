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
export function generateChallenge(kind: ChallengeKind, random?: () => number): Challenge {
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
