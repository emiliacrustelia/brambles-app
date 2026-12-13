// Chart legend with icons (PLAN §10.1): a swatch drawn with the same fill, hatch or dots as the
// chart, an icon and a word, so no outcome depends on colour. Generic and theme-driven.
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Defs, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/primitives/Text';
import { DotPattern, HatchPattern } from './Hatch';
import type { OutcomeFill } from './outcomeStyle';

export interface LegendItem {
  key: string;
  label: string;
  icon: string;
  swatch?: OutcomeFill;
  /** Alternative to `swatch`: any drawing, hidden from screen readers (the legend speaks as one). */
  node?: ReactNode;
}

/** Legend swatch size in points, the same in every theme. */
export const SWATCH = 16;

export function Swatch({ swatch, id }: { swatch: OutcomeFill; id: string }) {
  return (
    <Svg width={SWATCH} height={SWATCH} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        {swatch.pattern === 'hatch' ? <HatchPattern id={id} color={swatch.patternColor} /> : null}
        {swatch.pattern === 'dots' ? <DotPattern id={id} color={swatch.patternColor} /> : null}
      </Defs>
      <Rect x={0.5} y={0.5} width={SWATCH - 1} height={SWATCH - 1} fill={swatch.fill} stroke={swatch.stroke} strokeWidth={swatch.strokeWidth} />
      {swatch.pattern !== 'none' ? <Rect x={0.5} y={0.5} width={SWATCH - 1} height={SWATCH - 1} fill={`url(#${id})`} /> : null}
    </Svg>
  );
}

export function Legend({ items, label }: { items: readonly LegendItem[]; label: string }) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${items.map((i) => i.label).join(', ')}`}
      testID="chart-legend"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}
    >
      {items.map((i) => (
        <View key={i.key} style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
          {i.node ?? (i.swatch ? <Swatch swatch={i.swatch} id={`legend-${i.key}`} /> : null)}
          <Text variant="caption" importantForAccessibility="no">{i.icon ? `${i.icon} ${i.label}` : i.label}</Text>
        </View>
      ))}
    </View>
  );
}
