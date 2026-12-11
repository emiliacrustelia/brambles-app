import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import type { Op } from '@/engine/game/types';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import { spokenProblem } from './problemText';

export interface ProblemLineProps {
  op: Op;
  left: number;
  right: number;
}

const FONT_SCALE_CAP = 1.3; // play numerals are capped at 1.3x (§10)

const factory = (t: Theme) =>
  StyleSheet.create({
    box: { alignItems: 'center', justifyContent: 'center', minHeight: t.typography.sizes.problem * 1.2 },
    // One row, never wraps; the number texts shrink to fit before anything wraps.
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'nowrap', maxWidth: '100%' },
    num: { flexShrink: 1 },
    // Extra room around the operator so it stands apart from the digits.
    op: { marginHorizontal: t.spacing.md },
  });

/** Operator drawn as a thick, theme-coloured SVG glyph with a distinct shape per op. */
export function OperatorGlyph({ op, size, color, stroke }: { op: Op; size: number; color: string; stroke: number }) {
  const common = { stroke: color, strokeWidth: stroke, strokeLinecap: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" testID={`op-${op}`} importantForAccessibility="no" accessibilityElementsHidden>
      {op === 'add' ? (
        <>
          <Line x1={12} y1={4} x2={12} y2={20} {...common} />
          <Line x1={4} y1={12} x2={20} y2={12} {...common} />
        </>
      ) : null}
      {op === 'sub' ? <Line x1={3} y1={12} x2={21} y2={12} {...common} /> : null}
      {op === 'mul' ? (
        <>
          <Line x1={5} y1={5} x2={19} y2={19} {...common} />
          <Line x1={19} y1={5} x2={5} y2={19} {...common} />
        </>
      ) : null}
      {op === 'div' ? (
        <>
          <Line x1={3} y1={12} x2={21} y2={12} {...common} />
          <Circle cx={12} cy={4.5} r={2.8} fill={color} />
          <Circle cx={12} cy={19.5} r={2.8} fill={color} />
        </>
      ) : null}
    </Svg>
  );
}

/** "56 ÷ 8 =" in tabular numerals with a heavy operator glyph; read aloud as "56 divided by 8" (§3.3). */
export function ProblemLine({ op, left, right }: ProblemLineProps) {
  const s = useThemedStyles(factory);
  const { typography, colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const glyph = typography.sizes.problem * Math.min(fontScale || 1, FONT_SCALE_CAP) * 0.62;
  return (
    <View style={s.box} accessible accessibilityRole="text" accessibilityLabel={spokenProblem(op, left, right)} testID="problem-line">
      <View style={s.row} testID="problem-row">
        <Text variant="numeral" size="problem" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={FONT_SCALE_CAP} style={s.num}>
          {left}
        </Text>
        <View style={s.op}>
          <OperatorGlyph op={op} size={glyph} color={colors.text} stroke={4.5} />
        </View>
        <Text variant="numeral" size="problem" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={FONT_SCALE_CAP} style={s.num}>
          {`${right} =`}
        </Text>
      </View>
    </View>
  );
}
