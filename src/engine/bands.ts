// Familiarity bands (PLAN §7.4, A14, S19; client decision 2026-12-11 on §16.2 question 6).
// Not a contract: a shared helper that both the fact map (`familiarity.ts`, §7.4) and adaptive
// practice (the selector's known levels and review intervals, §4.2–§4.3) import, so the map and
// the selector always put a fact in the same level.
//
// A14 sets five levels by the median time to a right answer: < 2 s → level 5 (fastest, most
// familiar) … ≥ 8 s → level 1. The client decided the bands scale with the number of digits in
// the correct answer, because a two-digit answer takes longer to type: answers 0–9 keep the
// plan's 2 / 3 / 5 / 8 s, and answers 10–144 use 1.5 × those: 3 / 4.5 / 7.5 / 12 s.
import type { Fact } from './game/types';

/** A cell's familiarity level (§7.4): 5 = fastest and strongest … 1 = slowest; feeds `heatStop`. */
export type FamiliarityLevel = 1 | 2 | 3 | 4 | 5;

/**
 * Upper bounds (exclusive, in ms) of each level for one fact. A median below `level5BelowMs` is
 * level 5; below `level4BelowMs` level 4; below `level3BelowMs` level 3; below `level2BelowMs`
 * level 2; at or above `level2BelowMs` level 1.
 */
export interface FamiliarityBands {
  readonly level5BelowMs: number;
  readonly level4BelowMs: number;
  readonly level3BelowMs: number;
  readonly level2BelowMs: number;
}

/** §7.4 `BANDS_MS` (A14), for one-digit answers (0–9). */
export const ONE_DIGIT_BANDS: FamiliarityBands = Object.freeze({
  level5BelowMs: 2000,
  level4BelowMs: 3000,
  level3BelowMs: 5000,
  level2BelowMs: 8000,
});

/** Answers with 2 or more digits (10–144): 1.5 × the one-digit bands (client decision 2026-12-11). */
export const MULTI_DIGIT_BANDS: FamiliarityBands = Object.freeze({
  level5BelowMs: 3000,
  level4BelowMs: 4500,
  level3BelowMs: 7500,
  level2BelowMs: 12000,
});

/** Largest correct answer a fact can have (12 × 12, §3.1). */
export const MAX_ANSWER = 144;

/**
 * The band thresholds for a fact, from its correct answer (or the Fact itself). Answers are
 * integers 0–144 (§3.1); anything else throws a RangeError, as `makeFact` does, with no value in
 * the message.
 */
export function familiarityBands(answerOrFact: number | Pick<Fact, 'answer'>): FamiliarityBands {
  const answer = typeof answerOrFact === 'number' ? answerOrFact : answerOrFact.answer;
  if (!Number.isInteger(answer) || answer < 0 || answer > MAX_ANSWER) {
    throw new RangeError('answer out of range');
  }
  return answer < 10 ? ONE_DIGIT_BANDS : MULTI_DIGIT_BANDS;
}

/** §7.4: the level for a median time to a right answer, given the fact's bands. */
export function familiarityLevel(medianMs: number, bands: FamiliarityBands): FamiliarityLevel {
  if (medianMs < bands.level5BelowMs) return 5;
  if (medianMs < bands.level4BelowMs) return 4;
  if (medianMs < bands.level3BelowMs) return 3;
  if (medianMs < bands.level2BelowMs) return 2;
  return 1;
}
