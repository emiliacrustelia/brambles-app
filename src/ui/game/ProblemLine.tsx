import { StyleSheet, View } from 'react-native';
import type { Op } from '@/engine/game/types';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import { displayProblem, spokenProblem } from './problemText';

export interface ProblemLineProps {
  op: Op;
  left: number;
  right: number;
}

const factory = (t: Theme) => StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center', minHeight: t.typography.sizes.problem * 1.2 } });

/** "56 ÷ 8 =" in tabular numerals; read aloud as "56 divided by 8" (§3.3). */
export function ProblemLine({ op, left, right }: ProblemLineProps) {
  const s = useThemedStyles(factory);
  return (
    <View style={s.box} accessible accessibilityRole="text" accessibilityLabel={spokenProblem(op, left, right)} testID="problem-line">
      <Text variant="numeral" size="problem" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>
        {displayProblem(op, left, right)}
      </Text>
    </View>
  );
}
