import { configKey, configKeyAt, RULES_VERSION } from '@/engine/config';
import type { GameConfig } from '@/engine/game/types';
import { keyRulesVersion, setupChipLabel } from './progressModel';

const sprint: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul'] };

describe('keyRulesVersion', () => {
  it('reads the version prefix of a config key', () => {
    expect(keyRulesVersion(configKeyAt(sprint, 1))).toBe(1);
    expect(keyRulesVersion(configKey(sprint))).toBe(RULES_VERSION);
    expect(keyRulesVersion('r12|sprint|d=180')).toBe(12);
  });

  it('is null for a key without a version prefix', () => {
    expect(keyRulesVersion('sprint|d=180')).toBeNull();
    expect(keyRulesVersion('')).toBeNull();
  });
});

describe('setupChipLabel', () => {
  it('marks a setup played under earlier rules', () => {
    expect(setupChipLabel('Sprint · 3 min · ×', configKeyAt(sprint, RULES_VERSION - 1))).toBe('Sprint · 3 min · × (earlier rules)');
  });

  it('leaves the current rules, and keys it cannot read, unmarked', () => {
    expect(setupChipLabel('Sprint · 3 min · ×', configKey(sprint))).toBe('Sprint · 3 min · ×');
    expect(setupChipLabel('Sprint', 'sprint|d=180')).toBe('Sprint');
  });
});
