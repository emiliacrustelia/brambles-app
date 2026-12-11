// Time per problem (PLAN §8.2 Results): bars by time bin, stacked by outcome, with a legend and a
// table toggle. Bins come from `src/engine/histogram.ts`.
import { View } from 'react-native';
import { RAN_OUT_BIN, type HistogramBin } from '@/engine/histogram';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/primitives/Text';
import { ChartFrame } from './ChartFrame';
import { OutcomeLegend } from './OutcomeLegend';
import { StackedBars, type Bar } from './StackedBars';

const rangeText = (b: HistogramBin) => (b.bin === RAN_OUT_BIN ? en.charts.ranOut : en.charts.timeRange(b.fromMs ?? 0, b.toMs));

/** Spoken summary: how many problems, which bin held the most, and how many ran out. */
export function histogramSummary(bins: readonly HistogramBin[]): string {
  const total = bins.reduce((s, b) => s + b.total, 0);
  const regular = bins.filter((b) => b.bin !== RAN_OUT_BIN);
  const top = regular.reduce<HistogramBin | null>((m, b) => (b.total > 0 && (m === null || b.total > m.total) ? b : m), null);
  const ranOut = bins.find((b) => b.bin === RAN_OUT_BIN)?.total ?? 0;
  return en.charts.timeSummary(total, top ? rangeText(top) : null, ranOut);
}

export function Histogram({ bins }: { bins: readonly HistogramBin[] }) {
  const t = useTheme();
  const hasRanOut = bins.some((b) => b.bin === RAN_OUT_BIN);
  const bars: Bar[] = bins.map((b) => ({
    key: String(b.bin),
    label: b.bin === RAN_OUT_BIN ? en.charts.iconRanOut : en.charts.timeAxis(b.fromMs ?? 0, b.toMs),
    description: en.charts.timeBarLabel(rangeText(b), b.right, b.wrong, b.skipped),
    segments:
      b.bin === RAN_OUT_BIN
        ? [{ outcome: 'ranOut', n: b.skipped }]
        : [
            { outcome: 'right', n: b.right },
            { outcome: 'skipped', n: b.skipped },
            { outcome: 'wrong', n: b.wrong },
          ],
  }));
  return (
    <ChartFrame
      testID="time-histogram"
      title={en.charts.timeTitle}
      summary={histogramSummary(bins)}
      chart={
        <View style={{ gap: t.spacing.xs }}>
          <StackedBars bars={bars} />
          <Text variant="caption" style={{ textAlign: 'center' }}>
            {en.charts.timeAxisTitle}
          </Text>
        </View>
      }
      legend={<OutcomeLegend ranOut={hasRanOut} />}
      table={{
        columns: [en.charts.timeColumn, en.charts.right, en.charts.wrong, en.charts.skipped],
        rows: bins.map((b) => [rangeText(b), String(b.right), String(b.wrong), String(b.skipped)]),
      }}
    />
  );
}
