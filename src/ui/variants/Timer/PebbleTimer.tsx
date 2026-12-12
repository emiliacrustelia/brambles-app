// Cairn Timer: one stone per second for Countdown's per-problem clock (2-20 stones); for long
// clocks 10 stones of a tenth of the total each (PLAN §9.3, decision Q12). A stone is full while
// `progress` is above its share and hollow (outlined, no fill) once it has gone, so the state is
// shape and fill, never colour alone. Nothing here animates: stones switch at the steps the caller
// already writes into `progress`, which keeps Sprint and Versus stepped (A31).
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import type { TimerProps } from '../types';

/** Stones for a clock: one per second up to 20 seconds, otherwise 10 (Q12). */
export function pebbleCount(totalMs: number): number {
  const seconds = Math.round(totalMs / 1000);
  if (seconds > 20) return 10;
  return Math.max(1, seconds);
}

const factory = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', gap: t.spacing.xs, height: t.spacing.xl, alignItems: 'stretch' },
    cell: { flex: 1, borderRadius: t.radii.pill },
    hollow: {
      ...StyleSheet.absoluteFill,
      borderRadius: t.radii.pill,
      backgroundColor: t.colors.sunken,
      borderWidth: t.borderWidths.hairline,
      borderColor: t.colors.border,
      borderStyle: 'dashed',
    },
    fill: { ...StyleSheet.absoluteFill, borderRadius: t.radii.pill, backgroundColor: t.colors.progressFill },
  });

function Stone({ index, count, progress }: { index: number; count: number; progress: SharedValue<number> }) {
  const s = useThemedStyles(factory);
  // Full while the remaining fraction is above this stone's lower edge; the last stone empties at 0.
  const style = useAnimatedStyle(() => ({ opacity: progress.get() > index / count ? 1 : 0 }));
  return (
    <View style={s.cell} testID={`pebble-${index}`}>
      <View style={s.hollow} />
      <Animated.View style={[s.fill, style]} testID={`pebble-fill-${index}`} />
    </View>
  );
}


export function PebbleTimer({ totalMs, progress, accessibilityLabel }: TimerProps) {
  const s = useThemedStyles(factory);
  const count = pebbleCount(totalMs);
  return (
    <View style={s.row} accessible accessibilityRole="timer" accessibilityLabel={accessibilityLabel} accessibilityLiveRegion="none" testID="pebble-timer">
      {Array.from({ length: count }, (_, i) => (
        <Stone key={i} index={i} count={count} progress={progress} />
      ))}
    </View>
  );
}
