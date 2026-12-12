// Counter (Squared Paper, Lantern Hour): "Problem 8 of 20" as text only (PLAN §9.2, §9.3).
import { View } from 'react-native';
import { en } from '@/i18n/en';
import { Text } from '@/ui/primitives/Text';
import type { CountdownProgressProps } from '../types';

export function Counter({ current, total, accessibilityLabel }: CountdownProgressProps) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityValue={{ min: 1, max: total, now: current }} testID="counter-progress">
      <Text variant="label" tone="textMuted" maxFontSizeMultiplier={1.5} style={{ textAlign: 'center' }}>
        {en.play.problemOf(current, total)}
      </Text>
    </View>
  );
}
