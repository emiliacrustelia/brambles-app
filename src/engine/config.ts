// Game config: the config key (PLAN §2.6, A13, A29) and validation of untrusted input (setup,
// card JSON, restore: §2.6, §7.5, A41). Ranges: §2.2–§2.4, S15; NPC: §5.1, A12.
import { OPS_ORDER } from './facts';
import {
  RULES_VERSION,
  type ConfigErrorField,
  type ConfigKey,
  type ConfigValidation,
  type Focus,
  type GameConfig,
  type Mode,
  type NpcConfig,
  type NpcPreset,
  type Op,
  type ValidateConfig,
} from './game/types';

export { RULES_VERSION, OPS_ORDER };

/** Sprint D (§2.2, S15): 3–10 min in 1-min steps, default 3. */
export const SPRINT_MIN_SEC = 180;
export const SPRINT_MAX_SEC = 600;
export const SPRINT_STEP_SEC = 60;
export const SPRINT_DEFAULT_SEC = 180;

/** Countdown L (§2.3, S15): 2–20 s in 1-s steps, default 5. */
export const COUNTDOWN_MIN_SEC = 2;
export const COUNTDOWN_MAX_SEC = 20;
export const COUNTDOWN_DEFAULT_SEC = 5;

/** Custom NPC (§5.1, A12): accuracy and skip 0–100 in 5 % steps; average 1–10 s in 0.5 s steps. */
export const NPC_PCT_STEP = 5;
export const NPC_AVG_MIN_SEC = 1;
export const NPC_AVG_MAX_SEC = 10;
export const NPC_AVG_STEP_SEC = 0.5;

const MODES: readonly Mode[] = ['sprint', 'countdown', 'versus'];
const FOCUSES: readonly Focus[] = ['off', 'gentle', 'strong'];
const PRESETS: readonly NpcPreset[] = ['easy', 'medium', 'hard'];

/** Every rules version a stored row can carry: 1 to RULES_VERSION (restore, cards). */
export function isKnownRulesVersion(v: number): boolean {
  return Number.isInteger(v) && v >= 1 && v <= RULES_VERSION;
}

/**
 * The §2.6 key under a given rules version, so rows stored under an earlier version can be
 * checked (backup validation) and matched (a saved card) after a bump.
 */
export function configKeyAt(c: GameConfig, rulesVersion: number): string {
  const ops = OPS_ORDER.filter((o) => c.ops.includes(o)).join('+');
  switch (c.mode) {
    case 'sprint':
      return `r${rulesVersion}|sprint|d=${c.durationSec}|f=${c.focus}|ops=${ops}`;
    case 'countdown':
      return `r${rulesVersion}|countdown|t=${c.perProblemSec}|n=20|f=${c.focus}|ops=${ops}`;
    case 'versus': {
      const npc =
        c.npc.preset === 'custom'
          ? `custom:acc=${c.npc.accuracyPct},skip=${c.npc.skipPct},avg=${c.npc.avgSec.toFixed(1)}`
          : c.npc.preset;
      return `r${rulesVersion}|versus|d=300|npc=${npc}|f=${c.focus}|ops=${ops}`;
    }
  }
}

/** §2.6: the key under the current RULES_VERSION. */
export const configKey: ConfigKey = (c: GameConfig): string => configKeyAt(c, RULES_VERSION);

function isRecord(v: unknown): v is Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function hasOnlyKeys(o: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(o).every((k) => keys.includes(k));
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

function validPct(v: unknown): v is number {
  return isInt(v) && v >= 0 && v <= 100 && v % NPC_PCT_STEP === 0;
}

function validAvg(v: unknown): v is number {
  return (
    typeof v === 'number' &&
    Number.isFinite(v) &&
    v >= NPC_AVG_MIN_SEC &&
    v <= NPC_AVG_MAX_SEC &&
    Number.isInteger(v / NPC_AVG_STEP_SEC)
  );
}

function validateNpc(v: unknown): NpcConfig | null {
  if (!isRecord(v)) return null;
  if (PRESETS.includes(v.preset as NpcPreset)) {
    return hasOnlyKeys(v, ['preset']) ? { preset: v.preset as NpcPreset } : null;
  }
  if (v.preset !== 'custom') return null;
  if (!hasOnlyKeys(v, ['preset', 'accuracyPct', 'skipPct', 'avgSec'])) return null;
  if (!validPct(v.accuracyPct) || !validPct(v.skipPct) || !validAvg(v.avgSec)) return null;
  return { preset: 'custom', accuracyPct: v.accuracyPct, skipPct: v.skipPct, avgSec: v.avgSec };
}

function validateOps(v: unknown): Op[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > OPS_ORDER.length) return null;
  if (!v.every((o) => OPS_ORDER.includes(o as Op))) return null;
  if (new Set(v).size !== v.length) return null;
  return v.slice() as Op[];
}

const fail = (field: ConfigErrorField): ConfigValidation => ({ ok: false, field });

/**
 * Validates untrusted input into a GameConfig. Strict (A41): a plain object with exactly the
 * mode's keys (no unknown keys, else `shape`), safe whole numbers in range and on the step grid,
 * a non-empty duplicate-free subset of operations. The returned config is a fresh object; the
 * operations keep the order given (configKey canonicalises it).
 */
export const validateConfig: ValidateConfig = (input: unknown): ConfigValidation => {
  if (!isRecord(input)) return fail('shape');
  const mode = input.mode as Mode;
  if (!MODES.includes(mode)) return fail('mode');
  const modeKey = mode === 'sprint' ? 'durationSec' : mode === 'countdown' ? 'perProblemSec' : 'npc';
  if (!hasOnlyKeys(input, ['mode', 'ops', 'focus', modeKey])) return fail('shape');
  const ops = validateOps(input.ops);
  if (!ops) return fail('ops');
  const focus = input.focus as Focus;
  if (!FOCUSES.includes(focus)) return fail('focus');
  switch (mode) {
    case 'sprint': {
      const d = input.durationSec;
      if (!isInt(d) || d < SPRINT_MIN_SEC || d > SPRINT_MAX_SEC || d % SPRINT_STEP_SEC !== 0) return fail('durationSec');
      return { ok: true, config: { mode, durationSec: d, focus, ops } };
    }
    case 'countdown': {
      const t = input.perProblemSec;
      if (!isInt(t) || t < COUNTDOWN_MIN_SEC || t > COUNTDOWN_MAX_SEC) return fail('perProblemSec');
      return { ok: true, config: { mode, perProblemSec: t, focus, ops } };
    }
    case 'versus': {
      const npc = validateNpc(input.npc);
      if (!npc) return fail('npc');
      return { ok: true, config: { mode, npc, focus, ops } };
    }
  }
};
