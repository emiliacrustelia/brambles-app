// Pure helpers for the progress charts (PLAN §8.2 Progress / history). No React here.
import type { Q6Row, Q7Row } from '@/db/types';
import { RULES_VERSION } from '@/engine/config';
import type { Mode } from '@/engine/game/types';
import { en } from '@/i18n/en';

export type Range = 'last10' | 'last30' | 'all';
export const RANGE_SIZE: Record<Range, number> = { last10: 10, last30: 30, all: Number.POSITIVE_INFINITY };

/** Q6 rows (newest first) for one setup (or all, `configKey` null), cut to the range, oldest first. */
export function windowRows(rows: readonly Q6Row[], range: Range, configKey: string | null): Q6Row[] {
  const filtered = configKey === null ? rows : rows.filter((r) => r.config_key === configKey);
  return filtered.slice(0, RANGE_SIZE[range]).reverse();
}

/** True when every row shares one setup, so "best so far" means one thing. */
export function singleSetup(rows: readonly Q6Row[]): boolean {
  return rows.every((r) => r.config_key === rows[0]?.config_key);
}

export function windowText(range: Range, n: number, mode: Mode): string {
  return en.charts.windowText(range, n, en.charts.modePlural[mode]);
}

/** The rules version a §2.6 config key was made under (its `r<n>|` prefix), or null without one. */
export function keyRulesVersion(key: string): number | null {
  const m = /^r(\d+)\|/.exec(key);
  return m ? Number(m[1]) : null;
}

/**
 * A setup chip's label. Games played before a rules change keep their own key, so records start
 * over (A29); the same setup can then appear twice, and the older chip says why.
 */
export function setupChipLabel(title: string, key: string): string {
  const v = keyRulesVersion(key);
  return v !== null && v < RULES_VERSION ? en.charts.earlierRules(title) : title;
}

/** Setups seen in the rows, most recently played first. */
export function setupKeys(rows: readonly Q6Row[]): string[] {
  return [...new Set(rows.map((r) => r.config_key))];
}

export interface Lifetime {
  readonly right: number;
  readonly wrong: number;
  /** Skipped plus ran out. */
  readonly skipped: number;
}

export function lifetimeFrom(rows: readonly Q7Row[]): Lifetime {
  const n = (o: Q7Row['outcome']) => rows.find((r) => r.outcome === o)?.n ?? 0;
  return { right: n('right'), wrong: n('wrong'), skipped: n('skipped') + n('timed_out') };
}

export interface VersusCounts {
  readonly win: number;
  readonly loss: number;
  readonly tie: number;
}

export function versusCounts(rows: readonly Q6Row[]): VersusCounts {
  const c = (r: string) => rows.filter((x) => x.versus_result === r).length;
  return { win: c('win'), loss: c('loss'), tie: c('tie') };
}
