// Game setup state and validation (§8.2 Game setup, S8, S15, A24). Pure functions.
// Increment 1 saves cards with focus 'off': the adaptive selector ships in Increment 2.
import { configKey } from '@/features/_placeholders/config';
import type { GameConfig, Mode, NpcPreset, Op } from '@/engine/game/types';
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

export interface SetupState {
  readonly mode: Mode;
  readonly sprintMinutes: number;
  readonly countdownSec: number;
  readonly npc: NpcPreset;
  readonly ops: readonly Op[];
}

export const DEFAULT_SETUP: SetupState = {
  mode: 'sprint',
  sprintMinutes: SPRINT_DEFAULT,
  countdownSec: COUNTDOWN_DEFAULT,
  npc: 'medium',
  ops: OPS,
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

export function stepSprint(s: SetupState, delta: 1 | -1): SetupState {
  return { ...s, sprintMinutes: clamp(s.sprintMinutes + delta, SPRINT_MIN, SPRINT_MAX) };
}

export function stepCountdown(s: SetupState, delta: 1 | -1): SetupState {
  return { ...s, countdownSec: clamp(s.countdownSec + delta, COUNTDOWN_MIN, COUNTDOWN_MAX) };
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
  const base = { ops, focus: 'off' as const };
  switch (s.mode) {
    case 'sprint':
      return { ...base, mode: 'sprint', durationSec: clamp(s.sprintMinutes, SPRINT_MIN, SPRINT_MAX) * 60 };
    case 'countdown':
      return { ...base, mode: 'countdown', perProblemSec: clamp(s.countdownSec, COUNTDOWN_MIN, COUNTDOWN_MAX) };
    case 'versus':
      return { ...base, mode: 'versus', npc: { preset: s.npc } };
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
        : capitalise(c.npc.preset);
  return `${en.modes[c.mode]} · ${detail} · ${opsLabel(c.ops)}`;
}
