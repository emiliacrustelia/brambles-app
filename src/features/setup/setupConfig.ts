// Game setup state and validation (§8.2 Game setup, S8, S15, A24). Pure functions.
// New cards default to Practice focus Gentle (§4.5, A25); cards saved in Increment 1 keep 'off'
// in their stored config, so their config keys and records stay valid.
import { NPC_AVG_MAX_SEC, NPC_AVG_MIN_SEC, NPC_AVG_STEP_SEC, NPC_PCT_STEP, configKey } from '@/engine/config';
import type { Focus, GameConfig, Mode, NpcConfig, NpcPreset, Op } from '@/engine/game/types';
import { OP_SYMBOL } from '@/ui/game/problemText';
import { en } from '@/i18n/en';

export const OPS: readonly Op[] = ['add', 'sub', 'mul', 'div'];
export const SPRINT_MIN = 3;
export const SPRINT_MAX = 10;
export const SPRINT_DEFAULT = 3;
export const COUNTDOWN_MIN = 2;
export const COUNTDOWN_MAX = 20;
export const COUNTDOWN_DEFAULT = 5;
export const NPC_PRESETS: readonly NpcPreset[] = ['easy', 'medium', 'hard'];
/** The Opponent control's choices: the three presets plus Custom (S18, A12). */
export type NpcChoice = NpcPreset | 'custom';
export const NPC_CHOICES: readonly NpcChoice[] = [...NPC_PRESETS, 'custom'];

export interface CustomNpcValues {
  readonly accuracyPct: number;
  readonly skipPct: number;
  readonly avgSec: number;
}
export const CUSTOM_PCT_MIN = 0;
export const CUSTOM_PCT_MAX = 100;
export const CUSTOM_PCT_STEP = NPC_PCT_STEP;
export const CUSTOM_AVG_MIN = NPC_AVG_MIN_SEC;
export const CUSTOM_AVG_MAX = NPC_AVG_MAX_SEC;
export const CUSTOM_AVG_STEP = NPC_AVG_STEP_SEC;
/** Starting point when a parent first picks Custom: close to Medium. */
export const CUSTOM_NPC_DEFAULT: CustomNpcValues = { accuracyPct: 60, skipPct: 10, avgSec: 4 };

export interface SetupState {
  readonly mode: Mode;
  readonly sprintMinutes: number;
  readonly countdownSec: number;
  readonly npc: NpcChoice;
  /** Used only while `npc` is 'custom'; kept when the parent switches away and back. */
  readonly customNpc: CustomNpcValues;
  readonly ops: readonly Op[];
  /** Practice focus (§4.5): Gentle by default for new cards. */
  readonly focus: Focus;
}

/** The Practice focus control's choices, in display order (§8.2). */
export const FOCUS_CHOICES: readonly Focus[] = ['off', 'gentle', 'strong'];
export const FOCUS_DEFAULT: Focus = 'gentle';

export const DEFAULT_SETUP: SetupState = {
  mode: 'sprint',
  sprintMinutes: SPRINT_DEFAULT,
  countdownSec: COUNTDOWN_DEFAULT,
  npc: 'medium',
  customNpc: CUSTOM_NPC_DEFAULT,
  ops: OPS,
  focus: FOCUS_DEFAULT,
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

export function stepSprint(s: SetupState, delta: 1 | -1): SetupState {
  return { ...s, sprintMinutes: clamp(s.sprintMinutes + delta, SPRINT_MIN, SPRINT_MAX) };
}

export function stepCountdown(s: SetupState, delta: 1 | -1): SetupState {
  return { ...s, countdownSec: clamp(s.countdownSec + delta, COUNTDOWN_MIN, COUNTDOWN_MAX) };
}

/** "slowest: 10 s" is four times the average (§5.1: the slowest answer is 4 × A). */
export function slowestSec(avgSec: number): number {
  return avgSec * 4;
}

const trim = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
export const formatSec = (n: number) => `${trim(n)} s`;

/** Plain description of a custom opponent, in the style of the preset lines. */
export function describeCustomNpc(c: CustomNpcValues): string {
  return en.customNpc.description(formatSec(c.avgSec), c.accuracyPct, c.skipPct);
}

export function npcConfig(s: SetupState): NpcConfig {
  return s.npc === 'custom' ? { preset: 'custom', ...s.customNpc } : { preset: s.npc };
}

/** Toggles an operation; the last selected one cannot be turned off (S8). */
export function toggleOp(s: SetupState, op: Op): SetupState {
  const on = s.ops.includes(op);
  if (on && s.ops.length === 1) return s;
  const next = on ? s.ops.filter((o) => o !== op) : [...s.ops, op];
  return { ...s, ops: OPS.filter((o) => next.includes(o)) };
}

export function wouldRemoveLastOp(s: SetupState, op: Op): boolean {
  return s.ops.length === 1 && s.ops[0] === op;
}

export function toConfig(s: SetupState): GameConfig {
  const ops = OPS.filter((o) => s.ops.includes(o));
  const base = { ops, focus: s.focus };
  switch (s.mode) {
    case 'sprint':
      return { ...base, mode: 'sprint', durationSec: clamp(s.sprintMinutes, SPRINT_MIN, SPRINT_MAX) * 60 };
    case 'countdown':
      return { ...base, mode: 'countdown', perProblemSec: clamp(s.countdownSec, COUNTDOWN_MIN, COUNTDOWN_MAX) };
    case 'versus':
      return { ...base, mode: 'versus', npc: npcConfig(s) };
  }
}

export function setupConfigKey(s: SetupState): string {
  return configKey(toConfig(s));
}

export function opsLabel(ops: readonly Op[]): string {
  return OPS.filter((o) => ops.includes(o))
    .map((o) => OP_SYMBOL[o])
    .join(' ');
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Sprint · 3 min · + − × ÷" (child home, §8.2). */
export function cardTitle(c: GameConfig): string {
  const detail =
    c.mode === 'sprint'
      ? `${c.durationSec / 60} min`
      : c.mode === 'countdown'
        ? `${c.perProblemSec} s`
        : c.npc.preset === 'custom'
          ? en.customNpc.cardDetail(c.npc.accuracyPct, c.npc.skipPct, formatSec(c.npc.avgSec))
          : capitalise(c.npc.preset);
  return `${en.modes[c.mode]} · ${detail} · ${opsLabel(c.ops)}`;
}
