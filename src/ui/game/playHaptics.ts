// Haptics rules (PLAN §6.10, A34): only a correct answer and time-up, the theme's hint, gated by
// the profile's `haptics_on`. Never per key, never for a wrong, skipped or timed-out answer.
import type { HapticsAdapter } from '@/platform/types';
import type { Theme } from '@/theme/themes';
import type { Outcome } from '@/engine/game/types';

export interface PlayHaptics {
  onOutcome(outcome: Outcome): void;
  onTimeUp(): void;
}

export function createPlayHaptics(adapter: HapticsAdapter, theme: Theme, enabled: boolean): PlayHaptics {
  const play = (hint: Theme['feedback']['haptics']['correct']) => {
    if (!enabled || hint === 'none') return;
    void adapter.play(hint);
  };
  return {
    onOutcome: (outcome) => {
      if (outcome === 'right') play(theme.feedback.haptics.correct);
    },
    onTimeUp: () => play(theme.feedback.haptics.timeUp),
  };
}
