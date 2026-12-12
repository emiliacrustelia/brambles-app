// Fingerprints (PLAN §6.13): typed errors hash kind, code and a constant site string; untyped JS
// errors hash kind, error class and the top 5 frames. 16 lowercase hex characters from two
// independent 32-bit hashes (not cryptographic; it only groups identical errors).
import { FINGERPRINT_FRAMES, type EventKind } from './schema';

function hash32(s: string, seed: number, prime: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, prime) >>> 0;
  }
  // Final avalanche so short inputs differ in every nibble.
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return h >>> 0;
}

function hex16(input: string): string {
  const a = hash32(input, 0x811c9dc5, 0x01000193);
  const b = hash32(input, 0x9747b28c, 0x85ebca6b);
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

export function typedFingerprint(kind: EventKind, code: string, site: string): string {
  return hex16(`typed|${kind}|${code}|${site}`);
}

/** `frames` are already scrubbed; only the first 5 count. */
export function untypedFingerprint(kind: EventKind, errorClass: string, frames: readonly string[]): string {
  return hex16(`untyped|${kind}|${errorClass}|${frames.slice(0, FINGERPRINT_FRAMES).join('\n')}`);
}
