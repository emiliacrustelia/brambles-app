// Points per game (PLAN §8.2 Progress): a line over the games, a dashed best-so-far step line and
// a star at each record. One game draws a single point and no line. Static: nothing animates.
import Svg, { Circle, G, Line, Path, Polyline, Text as SvgText } from 'react-native-svg';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Text } from '@/ui/primitives/Text';
import { View } from 'react-native';
import { ChartFrame } from './ChartFrame';

export interface PointsGame {
  id: number;
  score: number;
  bestSoFar: number;
  record: boolean;
}

export interface PointsLineProps {
  /** Oldest first. */
  games: readonly PointsGame[];
  /** "last 10 Sprints", for the spoken summary. */
  windowText: string;
  /** Draw the best-so-far step line (only meaningful for one setup). */
  showBest: boolean;
}

const W = 320;
const H = 160;
const PAD = { left: 32, right: 12, top: 16, bottom: 12 };
const DASH = '6 4';

export function PointsLine({ games, windowText, showBest }: PointsLineProps) {
  const t = useTheme();
  const scores = games.map((g) => g.score);
  const lo = Math.min(0, ...scores);
  const hi = Math.max(1, ...scores, ...(showBest ? games.map((g) => g.bestSoFar) : []));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => (games.length === 1 ? PAD.left + plotW / 2 : PAD.left + (i / (games.length - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - ((v - lo) / (hi - lo)) * plotH;
  const font = { fontFamily: t.typography.fonts.body, fontSize: t.typography.sizes.caption, fill: t.colors.chart.axisText };

  const first = games[0];
  const last = games[games.length - 1];
  const summary = en.charts.pointsSummary(windowText, games.length, first?.score ?? 0, last?.score ?? 0, scores.length > 0 ? Math.max(...scores) : 0);

  // Step line: hold each best-so-far value until the next game.
  let step = '';
  games.forEach((g, i) => {
    step += i === 0 ? `M${x(0)},${y(g.bestSoFar)}` : ` H${x(i)} V${y(g.bestSoFar)}`;
  });

  return (
    <ChartFrame
      testID="points-line"
      title={en.charts.pointsTitle}
      summary={summary}
      chart={
        <View style={{ gap: t.spacing.xs }}>
          <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {[lo, hi].map((v) => (
              <G key={v}>
                <Line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke={t.colors.chart.gridLine} strokeWidth={1} />
                <SvgText x={PAD.left - 4} y={y(v) + 4} textAnchor="end" {...font}>
                  {String(v)}
                </SvgText>
              </G>
            ))}
            {showBest && games.length > 1 ? (
              <Path testID="best-line" d={step} fill="none" stroke={t.colors.chart.bar} strokeWidth={1} strokeDasharray={DASH} />
            ) : null}
            {games.length > 1 ? (
              <Polyline
                testID="points-polyline"
                points={games.map((g, i) => `${x(i)},${y(g.score)}`).join(' ')}
                fill="none"
                stroke={t.colors.chart.line}
                strokeWidth={t.borderWidths.outline}
              />
            ) : null}
            {games.map((g, i) => (
              <G key={g.id}>
                <Circle cx={x(i)} cy={y(g.score)} r={3} fill={t.colors.chart.line} />
                {g.record ? (
                  <SvgText testID={`record-${g.id}`} x={x(i)} y={y(g.score) - 7} textAnchor="middle" {...font}>
                    {en.charts.iconRecord}
                  </SvgText>
                ) : null}
              </G>
            ))}
          </Svg>
          <Text variant="caption" accessibilityElementsHidden importantForAccessibility="no">
            {`${en.charts.iconRecord} ${en.charts.recordMarker}${showBest ? ` · ${en.charts.dashedBest}` : ''}`}
          </Text>
        </View>
      }
      table={{
        columns: showBest
          ? [en.charts.gameColumn, en.charts.pointsColumn, en.charts.bestColumn, en.charts.noteColumn]
          : [en.charts.gameColumn, en.charts.pointsColumn, en.charts.noteColumn],
        rows: games.map((g, i) => [
          en.charts.gameNumber(i + 1),
          String(g.score),
          ...(showBest ? [String(g.bestSoFar)] : []),
          g.record ? en.charts.recordMarker : '',
        ]),
      }}
    />
  );
}
