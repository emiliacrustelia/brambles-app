// Sunny Squares Timer: a shrinking bar. Animates `transform: scaleX` from the leading edge
// (never `width`, A31), so every update is a UI-thread property change. It never changes colour
// (no red timers, §10.2); `progressFill` on `sunken` plus the outline meets 3:1 (§9.7).
// The caller drives `progress` (see usePlayClock); this component only draws it.
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { TimerProps } from '../types';

const factory = (t: Theme) =>
  StyleSheet.create({
    track: {
      height: 18,
      borderRadius: t.radii.pill,
      borderWidth: t.borderWidths.outline,
      borderColor: t.colors.outline,
      backgroundColor: t.colors.sunken,
      overflow: 'hidden',
    },
    fill: {
      flex: 1,
      backgroundColor: t.colors.progressFill,
      transformOrigin: 'left center',
    },
  });

export function BarTimer({ progress, accessibilityLabel }: TimerProps) {
  const s = useThemedStyles(factory);
  const animated = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.get() }] }));
  return (
    <View
      style={s.track}
      accessible
      accessibilityRole="timer"
      accessibilityLabel={accessibilityLabel}
      accessibilityLiveRegion="none"
      testID="bar-timer"
    >
      <Animated.View testID="bar-timer-fill" style={[s.fill, animated]} />
    </View>
  );
}
