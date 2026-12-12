// StoneSlot (Cairn) and Pill (Squared Paper's calmer cousin, Lantern Hour): one shape holding the
// whole answer (up to 3 digits). Right and wrong are shown by a glyph beside the shape and by the
// outline (solid heavier / dashed), never by colour alone. The Pill's caret is static: nothing
// blinks or loops (PLAN §10.2).
import { StyleSheet, View } from 'react-native';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import { boxShadowSupported, shadowStyle } from '@/ui/primitives/shadow';
import type { AnswerSlotProps } from '../types';

const factory = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.spacing.sm },
    shape: {
      minWidth: t.layout.minTapTarget * 3,
      // Tall enough for the answer digits at this theme's size, plus room to breathe.
      height: Math.round(t.typography.sizes.answerDigit * t.typography.lineHeight.body) + t.spacing.lg,
      paddingHorizontal: t.spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: t.colors.sunken,
    },
    stone: { borderRadius: t.radii.lg },
    pill: {
      borderRadius: t.radii.pill,
      borderWidth: t.borderWidths.outline,
      borderColor: t.colors.outline,
    },
    right: { borderColor: t.colors.status.correct },
    wrong: { borderColor: t.colors.status.wrong, borderStyle: 'dashed' },
    caret: { width: t.borderWidths.outline, height: t.typography.sizes.answerDigit, marginLeft: t.spacing.xs, backgroundColor: t.colors.accent },
    mark: { width: t.spacing.xxl, alignItems: 'center' },
  });

function Mark({ state }: Pick<AnswerSlotProps, 'state'>) {
  const s = useThemedStyles(factory);
  return (
    <View style={s.mark} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Text variant="strong">{state === 'right' ? '✓' : state === 'wrong' ? '✕' : ''}</Text>
    </View>
  );
}

function Digits({ entry }: { entry: string }) {
  return (
    <Text variant="numeral" size="answerDigit" maxFontSizeMultiplier={1.3}>
      {entry}
    </Text>
  );
}

export function StoneSlot({ entry, state }: AnswerSlotProps) {
  const t = useTheme();
  const s = useThemedStyles(factory);
  const supported = boxShadowSupported();
  // The hollow is an inset shadow; where that fails, a hairline border keeps the hollow visible.
  const hollow = supported ? shadowStyle(t.shadows.sunken, true) : { borderWidth: t.borderWidths.hairline, borderColor: t.colors.border };
  // Right and wrong add an outline weight and style on top of the glyph; Cairn's outlines are 0 wide.
  const cue = state === 'idle' ? null : { borderWidth: t.borderWidths.focus, ...(state === 'right' ? s.right : s.wrong) };
  return (
    <View style={s.row} accessible accessibilityRole="text" accessibilityLabel={en.play.answerEntry(entry)} testID="answer-slot">
      <View style={[s.shape, s.stone, hollow, cue]} testID="stone-slot">
        <Digits entry={entry} />
      </View>
      <Mark state={state} />
    </View>
  );
}

export function Pill({ entry, state }: AnswerSlotProps) {
  const s = useThemedStyles(factory);
  return (
    <View style={s.row} accessible accessibilityRole="text" accessibilityLabel={en.play.answerEntry(entry)} testID="answer-slot">
      <View style={[s.shape, s.pill, state === 'right' && s.right, state === 'wrong' && s.wrong]} testID="pill-slot">
        <Digits entry={entry} />
        {state === 'idle' ? <View style={s.caret} testID="pill-caret" /> : null}
      </View>
      <Mark state={state} />
    </View>
  );
}
