import * as fc from 'fast-check';

import { ALL_SUBSETS } from '../../test/engine/subsets';
import { RULES_VERSION, configKey, configKeyAt, isKnownRulesVersion, validateConfig } from './config';
import type { GameConfig, Op } from './game/types';

describe('configKey (§2.6, A13, A29)', () => {
  it('matches the plan examples', () => {
    expect(configKey({ mode: 'sprint', durationSec: 180, focus: 'gentle', ops: ['mul', 'add'] })).toBe(
      'r2|sprint|d=180|f=gentle|ops=add+mul',
    );
    expect(configKey({ mode: 'countdown', perProblemSec: 5, focus: 'off', ops: ['div'] })).toBe('r2|countdown|t=5|n=20|f=off|ops=div');
    expect(configKey({ mode: 'versus', npc: { preset: 'hard' }, focus: 'strong', ops: ['sub', 'add'] })).toBe(
      'r2|versus|d=300|npc=hard|f=strong|ops=add+sub',
    );
  });

  it('formats custom NPC values with one decimal for the average', () => {
    const c = (avgSec: number): GameConfig => ({
      mode: 'versus',
      npc: { preset: 'custom', accuracyPct: 85, skipPct: 5, avgSec },
      focus: 'off',
      ops: ['add', 'sub', 'mul', 'div'],
    });
    expect(configKey(c(3))).toBe('r2|versus|d=300|npc=custom:acc=85,skip=5,avg=3.0|f=off|ops=add+sub+mul+div');
    expect(configKey(c(2.5))).toContain('avg=2.5');
  });

  it('includes the rules version (2 since the selector change of 2026-12-13)', () => {
    expect(RULES_VERSION).toBe(2);
    expect(configKey({ mode: 'sprint', durationSec: 600, focus: 'off', ops: ['add'] }).startsWith(`r${RULES_VERSION}|`)).toBe(true);
  });

  it('configKeyAt rebuilds the key of an earlier rules version; only 1 to RULES_VERSION are known', () => {
    const c: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'gentle', ops: ['mul', 'add'] };
    expect(configKeyAt(c, 1)).toBe('r1|sprint|d=180|f=gentle|ops=add+mul');
    expect(configKeyAt(c, RULES_VERSION)).toBe(configKey(c));
    expect([0, 1, 2, 3, 1.5, -1].map(isKnownRulesVersion)).toEqual([false, true, true, false, false, false]);
  });

  it('ignores the order operations were picked in', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ALL_SUBSETS), fc.integer(), (ops, seed) => {
        const shuffled = [...ops].sort((a, b) => ((a.charCodeAt(1) * seed) % 7) - ((b.charCodeAt(1) * seed) % 7));
        const a: GameConfig = { mode: 'countdown', perProblemSec: 7, focus: 'gentle', ops };
        expect(configKey({ ...a, ops: shuffled })).toBe(configKey(a));
      }),
    );
  });

  it('differs per practice focus', () => {
    const keys = (['off', 'gentle', 'strong'] as const).map((focus) => configKey({ mode: 'sprint', durationSec: 180, focus, ops: ['add'] }));
    expect(new Set(keys).size).toBe(3);
  });
});

describe('validateConfig (§2.2–§2.6, §5.1, A12, A41)', () => {
  const base = { focus: 'gentle', ops: ['add'] };

  it('accepts every Sprint duration 180–600 in 60 s steps and nothing else', () => {
    for (let d = 0; d <= 700; d += 30) {
      const r = validateConfig({ ...base, mode: 'sprint', durationSec: d });
      expect(r.ok).toBe(d >= 180 && d <= 600 && d % 60 === 0);
      if (!r.ok) expect(r.field).toBe('durationSec');
    }
    expect(validateConfig({ ...base, mode: 'sprint', durationSec: 180.5 })).toEqual({ ok: false, field: 'durationSec' });
    expect(validateConfig({ ...base, mode: 'sprint', durationSec: '180' })).toEqual({ ok: false, field: 'durationSec' });
    expect(validateConfig({ ...base, mode: 'sprint' })).toEqual({ ok: false, field: 'durationSec' });
  });

  it('accepts Countdown 2–20 s in whole seconds', () => {
    for (let t = 0; t <= 22; t++) {
      expect(validateConfig({ ...base, mode: 'countdown', perProblemSec: t }).ok).toBe(t >= 2 && t <= 20);
    }
    expect(validateConfig({ ...base, mode: 'countdown', perProblemSec: 5.5 })).toEqual({ ok: false, field: 'perProblemSec' });
    expect(validateConfig({ ...base, mode: 'countdown', perProblemSec: Number.NaN })).toEqual({ ok: false, field: 'perProblemSec' });
  });

  it('accepts the NPC presets and custom values on the A12 grid', () => {
    for (const preset of ['easy', 'medium', 'hard']) {
      expect(validateConfig({ ...base, mode: 'versus', npc: { preset } }).ok).toBe(true);
    }
    const custom = (accuracyPct: unknown, skipPct: unknown, avgSec: unknown) =>
      validateConfig({ ...base, mode: 'versus', npc: { preset: 'custom', accuracyPct, skipPct, avgSec } });
    expect(custom(85, 5, 3).ok).toBe(true);
    expect(custom(0, 100, 1).ok).toBe(true);
    expect(custom(100, 0, 10).ok).toBe(true);
    expect(custom(100, 0, 9.5).ok).toBe(true);
    for (const bad of [
      [87, 5, 3],
      [85, 3, 3],
      [105, 0, 3],
      [-5, 0, 3],
      [85, 5, 0.5],
      [85, 5, 10.5],
      [85, 5, 3.25],
      [85, 5, Infinity],
      ['85', 5, 3],
    ]) {
      expect(custom(bad[0], bad[1], bad[2])).toEqual({ ok: false, field: 'npc' });
    }
    expect(validateConfig({ ...base, mode: 'versus', npc: { preset: 'impossible' } })).toEqual({ ok: false, field: 'npc' });
    expect(validateConfig({ ...base, mode: 'versus', npc: { preset: 'easy', avgSec: 3 } })).toEqual({ ok: false, field: 'npc' });
    expect(validateConfig({ ...base, mode: 'versus', npc: { preset: 'custom', accuracyPct: 85, skipPct: 5, avgSec: 3, x: 1 } })).toEqual({
      ok: false,
      field: 'npc',
    });
    expect(validateConfig({ ...base, mode: 'versus', npc: null })).toEqual({ ok: false, field: 'npc' });
  });

  it('requires a non-empty, duplicate-free subset of operations', () => {
    const v = (ops: unknown) => validateConfig({ mode: 'sprint', durationSec: 180, focus: 'off', ops });
    for (const ops of ALL_SUBSETS) expect(v([...ops]).ok).toBe(true);
    expect(v([])).toEqual({ ok: false, field: 'ops' });
    expect(v(['add', 'add'])).toEqual({ ok: false, field: 'ops' });
    expect(v(['pow'])).toEqual({ ok: false, field: 'ops' });
    expect(v('add')).toEqual({ ok: false, field: 'ops' });
    expect(v(['add', 'sub', 'mul', 'div', 'add'])).toEqual({ ok: false, field: 'ops' });
  });

  it('checks focus, mode and shape', () => {
    expect(validateConfig({ ...base, focus: 'max', mode: 'sprint', durationSec: 180 })).toEqual({ ok: false, field: 'focus' });
    expect(validateConfig({ ...base, mode: 'marathon' })).toEqual({ ok: false, field: 'mode' });
    expect(validateConfig(null)).toEqual({ ok: false, field: 'shape' });
    expect(validateConfig([1])).toEqual({ ok: false, field: 'shape' });
    expect(validateConfig('sprint')).toEqual({ ok: false, field: 'shape' });
    expect(validateConfig(new Date())).toEqual({ ok: false, field: 'shape' });
    // Unknown keys, including another mode's field, are rejected (A41).
    expect(validateConfig({ ...base, mode: 'sprint', durationSec: 180, extra: 1 })).toEqual({ ok: false, field: 'shape' });
    expect(validateConfig({ ...base, mode: 'sprint', durationSec: 180, perProblemSec: 5 })).toEqual({ ok: false, field: 'shape' });
    expect(validateConfig(Object.assign(Object.create(null), { ...base, mode: 'countdown', perProblemSec: 5 })).ok).toBe(true);
  });

  it('round-trips every valid config through JSON unchanged, as a fresh object', () => {
    const arb = fc.oneof(
      fc.record({ mode: fc.constant('sprint' as const), durationSec: fc.integer({ min: 3, max: 10 }).map((m) => m * 60) }),
      fc.record({ mode: fc.constant('countdown' as const), perProblemSec: fc.integer({ min: 2, max: 20 }) }),
      fc.record({
        mode: fc.constant('versus' as const),
        npc: fc.oneof(
          fc.constantFrom({ preset: 'easy' as const }, { preset: 'medium' as const }, { preset: 'hard' as const }),
          fc.record({
            preset: fc.constant('custom' as const),
            accuracyPct: fc.integer({ min: 0, max: 20 }).map((n) => n * 5),
            skipPct: fc.integer({ min: 0, max: 20 }).map((n) => n * 5),
            avgSec: fc.integer({ min: 2, max: 20 }).map((n) => n / 2),
          }),
        ),
      }),
    );
    fc.assert(
      fc.property(arb, fc.constantFrom(...ALL_SUBSETS), fc.constantFrom('off', 'gentle', 'strong' as const), (m, ops, focus) => {
        const c = { ...m, ops: [...ops] as Op[], focus } as GameConfig;
        const r = validateConfig(JSON.parse(JSON.stringify(c)));
        expect(r).toEqual({ ok: true, config: c });
        if (r.ok) expect(r.config).not.toBe(c);
      }),
    );
  });
});
