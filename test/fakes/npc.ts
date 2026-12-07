// Test fake (not a contract): an NpcModel that plays a fixed script (PLAN §5.2, §5.4), injected
// into `step` through EngineDeps. Problem k gets script[k]; past the end it repeats the last.
import type { NpcConfig } from '@/engine/game/types';
import type { NpcModel, NpcParams, NpcSample, RngState } from '@/engine/ports';

export class ScriptedNpcModel implements NpcModel {
  readonly calibrated: NpcConfig[] = [];
  readonly sampled: number[] = [];

  constructor(private readonly script: readonly NpcSample[]) {
    if (script.length === 0) throw new RangeError('a script needs at least one sample');
  }

  calibrate(npc: NpcConfig): NpcParams {
    this.calibrated.push(npc);
    return { avgMs: 4000, minMs: 1000, maxMs: 15000, mu: 0, sigma: 0, cdfMin: 0, cdfMax: 1, skip: 0, accuracy: 1 };
  }

  /** Returns the RNG state unchanged: the script replaces the three uniforms. */
  sample(_params: NpcParams, k: number, rng: RngState): { sample: NpcSample; rng: RngState } {
    this.sampled.push(k);
    return { sample: this.script[Math.min(k, this.script.length - 1)], rng };
  }
}
