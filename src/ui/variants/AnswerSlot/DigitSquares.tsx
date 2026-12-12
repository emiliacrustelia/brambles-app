// Sunny Squares AnswerSlot: three bordered squares, one digit each (answers go up to 144).
import { StyleSheet, View } from 'react-native';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import type { AnswerSlotProps } from '../types';

const factory = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.spacing.sm },
    square: {
      width: 56,
      height: 68,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: t.radii.md,
      borderWidth: t.borderWidths.outline,
      borderColor: t.colors.outline,
      backgroundColor: t.colors.sunken,
      boxShadow: t.shadows.sunken.boxShadow,
    },
    right: { borderColor: t.colors.status.correct },
    // Wrong keeps the same outline weight; the mark beside the squares carries the meaning.
    wrong: { borderColor: t.colors.status.wrong, borderStyle: 'dashed' },
    mark: { width: 32, alignItems: 'center' },
  });

export function DigitSquares({ entry, maxDigits = 3, state }: AnswerSlotProps) {
  const s = useThemedStyles(factory);
  const slots = Array.from({ length: maxDigits }, (_, i) => entry[i] ?? '');
  return (
    <View style={s.row} accessible accessibilityRole="text" accessibilityLabel={en.play.answerEntry(entry)} testID="answer-slot">
      {slots.map((d, i) => (
        <View key={i} testID={`digit-square-${i}`} style={[s.square, state === 'right' && s.right, state === 'wrong' && s.wrong]}>
          <Text variant="numeral" size="answerDigit" maxFontSizeMultiplier={1.3}>
            {d}
          </Text>
        </View>
      ))}
      <View style={s.mark} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="strong" tone="text">
          {state === 'right' ? '✓' : state === 'wrong' ? '✕' : ''}
        </Text>
      </View>
    </View>
  );
}
