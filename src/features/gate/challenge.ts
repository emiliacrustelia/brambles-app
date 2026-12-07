// Gate challenges (A15, A39): a random number shown in words, never arithmetic.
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

/** `random` returns [0, 1); inject a seeded one in tests. */
export function generateChallenge(kind: ChallengeKind, random: () => number = Math.random): Challenge {
  const [lo, hi] = RANGES[kind];
  const value = Math.min(hi, lo + Math.floor(random() * (hi - lo + 1)));
  return { kind, value, words: numberToWords(value) };
}

/** A fresh challenge that differs from `previous`. */
export function freshChallenge(
  kind: ChallengeKind,
  previous: Challenge | null,
  random: () => number = Math.random,
): Challenge {
  let next = generateChallenge(kind, random);
  for (let i = 0; i < 5 && previous && next.value === previous.value; i++) next = generateChallenge(kind, random);
  return next;
}

export function isCorrect(challenge: Challenge, entry: string): boolean {
  return entry === String(challenge.value);
}
