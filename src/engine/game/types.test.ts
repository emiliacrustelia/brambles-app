// Contract C1 checks (docs/CONTRACTS.md). The function below is a verbatim copy of the PLAN §2.6
// configKey code, typed against the contract's GameConfig: `npm run typecheck` fails if the
// contract drifts from the field names the plan uses. Step 03a's real configKey lives in
// src/engine/config.ts and has its own tests.
import { RULES_VERSION, type GameConfig, type Op } from './types';

const OPS_ORDER: Op[] = ['add', 'sub', 'mul', 'div'];

function configKey(c: GameConfig): string {
  const ops = OPS_ORDER.filter(o => c.ops.includes(o)).join('+');
  switch (c.mode) {
    case 'sprint':    return `r${RULES_VERSION}|sprint|d=${c.durationSec}|f=${c.focus}|ops=${ops}`;
    case 'countdown': return `r${RULES_VERSION}|countdown|t=${c.perProblemSec}|n=20|f=${c.focus}|ops=${ops}`;
    case 'versus': {
      const npc = c.npc.preset === 'custom'
        ? `custom:acc=${c.npc.accuracyPct},skip=${c.npc.skipPct},avg=${c.npc.avgSec.toFixed(1)}`
        : c.npc.preset;
      return `r${RULES_VERSION}|versus|d=300|npc=${npc}|f=${c.focus}|ops=${ops}`;
    }
  }
}

describe('engine contract C1', () => {
  it('RULES_VERSION is 2 (§2.6; developer decision 2026-12-13)', () => {
    expect(RULES_VERSION).toBe(2);
  });

  it('the §2.6 configKey code runs against GameConfig', () => {
    expect(configKey({ mode: 'sprint', durationSec: 180, focus: 'gentle', ops: ['mul', 'add'] })).toBe(
      'r2|sprint|d=180|f=gentle|ops=add+mul',
    );
    expect(configKey({ mode: 'countdown', perProblemSec: 5, focus: 'off', ops: ['div'] })).toBe(
      'r2|countdown|t=5|n=20|f=off|ops=div',
    );
    expect(configKey({ mode: 'versus', npc: { preset: 'easy' }, focus: 'strong', ops: ['sub', 'add'] })).toBe(
      'r2|versus|d=300|npc=easy|f=strong|ops=add+sub',
    );
    expect(
      configKey({
        mode: 'versus',
        npc: { preset: 'custom', accuracyPct: 85, skipPct: 5, avgSec: 3 },
        focus: 'off',
        ops: ['add', 'sub', 'mul', 'div'],
      }),
    ).toBe('r2|versus|d=300|npc=custom:acc=85,skip=5,avg=3.0|f=off|ops=add+sub+mul+div');
  });
});
