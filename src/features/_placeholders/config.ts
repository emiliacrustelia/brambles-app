// PLACEHOLDER for 03a's `src/engine/config.ts` (deleted at merge). Same format as PLAN §2.6.
import type { GameConfig, Op } from '@/engine/game/types';

const RULES_VERSION = 1;
const OPS_ORDER: Op[] = ['add', 'sub', 'mul', 'div'];

export function configKey(c: GameConfig): string {
  const ops = OPS_ORDER.filter((o) => c.ops.includes(o)).join('+');
  switch (c.mode) {
    case 'sprint':
      return `r${RULES_VERSION}|sprint|d=${c.durationSec}|f=${c.focus}|ops=${ops}`;
    case 'countdown':
      return `r${RULES_VERSION}|countdown|t=${c.perProblemSec}|n=20|f=${c.focus}|ops=${ops}`;
    case 'versus': {
      const npc =
        c.npc.preset === 'custom'
          ? `custom:acc=${c.npc.accuracyPct},skip=${c.npc.skipPct},avg=${c.npc.avgSec.toFixed(1)}`
          : c.npc.preset;
      return `r${RULES_VERSION}|versus|d=300|npc=${npc}|f=${c.focus}|ops=${ops}`;
    }
  }
}
