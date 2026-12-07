// Seeded RNG (PLAN §3.2, A11, §6.4): sfc32 with plain-data state, seeded through splitmix32 from
// (game seed, stream label). Every function is pure: it takes a state and returns a new one.
import type { Rng, RngDraw, RngState, RngStream } from './ports';

const TWO_POW_32 = 4294967296;

/** sfc32 outputs discarded after seeding, so nearby seeds decorrelate (common practice). */
const WARM_UP = 12;

/** FNV-1a over the label's UTF-16 code units: a fixed 32-bit tag per stream label. */
export function labelHash(label: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** One splitmix32 step: returns the output and the advanced 32-bit state. */
export function splitmix32(x: number): { value: number; next: number } {
  const next = (x + 0x9e3779b9) | 0;
  let t = next ^ (next >>> 16);
  t = Math.imul(t, 0x21f0aaad);
  t ^= t >>> 15;
  t = Math.imul(t, 0x735a2d97);
  t ^= t >>> 15;
  return { value: t >>> 0, next: next >>> 0 };
}

/** One sfc32 step on plain-data state. */
export function sfc32(s: RngState): RngDraw<number> {
  let a = s.a | 0;
  let b = s.b | 0;
  let c = s.c | 0;
  let d = s.d | 0;
  let t = (a + b) | 0;
  a = b ^ (b >>> 9);
  b = (c + (c << 3)) | 0;
  c = (c << 21) | (c >>> 11);
  d = (d + 1) | 0;
  t = (t + d) | 0;
  c = (c + t) | 0;
  return { value: t >>> 0, state: { a: a >>> 0, b: b >>> 0, c: c >>> 0, d: d >>> 0 } };
}

/**
 * Derives a stream's sfc32 state from (game seed, label): splitmix32 seeded with the game seed,
 * the label's hash mixed into the first output, then four words for a, b, c, d. Streams with
 * different labels are independent (A11).
 */
export function seedStream(gameSeed: number, stream: RngStream | string): RngState {
  let x = (gameSeed >>> 0) ^ labelHash(stream);
  const words: number[] = [];
  for (let i = 0; i < 4; i++) {
    const r = splitmix32(x);
    words.push(r.value);
    x = r.next;
  }
  let state: RngState = { a: words[0], b: words[1], c: words[2], d: words[3] };
  for (let i = 0; i < WARM_UP; i++) state = sfc32(state).state;
  return state;
}

export function nextUint32(state: RngState): RngDraw<number> {
  return sfc32(state);
}

/** One output scaled to [0, 1). Consumes exactly one output. */
export function uniform(state: RngState): RngDraw<number> {
  const r = sfc32(state);
  return { value: r.value / TWO_POW_32, state: r.state };
}

/**
 * An integer in [0, n) from exactly one output. The bias of the multiply method is below
 * n / 2^32, far under anything measurable for pools of at most 663 facts.
 */
export function intBelow(state: RngState, n: number): RngDraw<number> {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('intBelow needs a positive integer');
  const r = sfc32(state);
  return { value: Math.floor((r.value / TWO_POW_32) * n), state: r.state };
}

/** The C3 `Rng` port. */
export const rng: Rng = {
  seed: seedStream,
  nextUint32,
  uniform,
};
