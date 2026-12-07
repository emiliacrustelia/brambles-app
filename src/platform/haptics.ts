// expo-haptics behind the C8 HapticsAdapter (PLAN §6.10, A18, A34). Only the lightest impact
// styles: impactLight and selection → Light, impactSoft → Soft; 'none' plays nothing. Callers
// decide when (correct and time-up only, gated by the profile's `haptics_on`). Never throws.
// Changes here need the `human-reviewed` label.
import * as Haptics from 'expo-haptics';
import type { HapticHint } from '@/theme/themes';
import type { HapticsAdapter } from './types';

const STYLE: Record<Exclude<HapticHint, 'none'>, Haptics.ImpactFeedbackStyle> = {
  selection: Haptics.ImpactFeedbackStyle.Light,
  impactLight: Haptics.ImpactFeedbackStyle.Light,
  impactSoft: Haptics.ImpactFeedbackStyle.Soft,
};

export const hapticsAdapter: HapticsAdapter = {
  async play(hint) {
    if (hint === 'none') return;
    try {
      await Haptics.impactAsync(STYLE[hint]);
    } catch {
      // A device without a haptic engine, or haptics off at system level: nothing to do.
    }
  },
};
