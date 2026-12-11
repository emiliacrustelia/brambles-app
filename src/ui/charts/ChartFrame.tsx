// Shared frame for every chart (PLAN §6.8): a heading, the chart with a spoken summary, an
// optional legend, and a "Show as table" toggle that swaps the drawing for a plain table.
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/primitives/Button';
import { Text } from '@/ui/primitives/Text';

export interface ChartTable {
  columns: readonly string[];
  rows: readonly (readonly string[])[];
}

export interface ChartFrameProps {
  title: string;
  /** Spoken summary of the whole chart. */
  summary: string;
  chart: ReactNode;
  legend?: ReactNode;
  table: ChartTable;
  testID?: string;
}

export function ChartFrame({ title, summary, chart, legend, table, testID }: ChartFrameProps) {
  const t = useTheme();
  const [asTable, setAsTable] = useState(false);
  return (
    <View testID={testID} style={{ gap: t.spacing.sm }}>
      <Text variant="strong" accessibilityRole="header">
        {title}
      </Text>
      {asTable ? (
        <View testID={testID ? `${testID}-table` : undefined} accessibilityRole="list" style={{ gap: t.spacing.xs }}>
          <View style={{ flexDirection: 'row' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {table.columns.map((c) => (
              <Text key={c} variant="caption" style={{ flex: 1 }}>
                {c}
              </Text>
            ))}
          </View>
          {table.rows.map((row, i) => (
            <View
              key={i}
              accessible
              accessibilityLabel={row.map((cell, c) => `${table.columns[c]}: ${cell}`).join(', ')}
              style={{
                flexDirection: 'row',
                paddingTop: t.spacing.xs,
                borderTopWidth: t.borderWidths.hairline,
                borderTopColor: t.colors.gridLine,
              }}
            >
              {row.map((cell, c) => (
                <Text key={c} style={{ flex: 1 }}>
                  {cell}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ) : (
        <View accessible accessibilityRole="image" accessibilityLabel={summary} testID={testID ? `${testID}-chart` : undefined}>
          {chart}
        </View>
      )}
      {legend}
      <Button label={asTable ? en.charts.showChart : en.charts.showTable} variant="quiet" onPress={() => setAsTable((v) => !v)} />
    </View>
  );
}
