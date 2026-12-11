// Stacked bars by outcome, drawn with react-native-svg (PLAN §6.8). Shared by the histogram and the
// per-game outcome bars. Static: no animation. Right is solid, skipped is dotted with a 1 px
// outline, wrong is hatched, so no segment relies on colour.
import { useId } from 'react';
import Svg, { Defs, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';
import { DotPattern, HatchPattern } from './Hatch';
import { outcomeFill, patternId, type ChartOutcome } from './outcomeStyle';

export interface BarSegment {
  outcome: ChartOutcome;
  n: number;
}

export interface Bar {
  key: string;
  /** Short x-axis label; empty string leaves the axis unlabelled for this bar. */
  label: string;
  /** Drawn bottom to top. */
  segments: readonly BarSegment[];
  /** Spoken label for this bar (for screen readers, used as a testID-friendly handle). */
  description: string;
}

const W = 320;
const H = 150;
const PAD = { left: 28, right: 4, top: 8, bottom: 22 };

export function StackedBars({ bars, testID }: { bars: readonly Bar[]; testID?: string }) {
  const t = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const totals = bars.map((b) => b.segments.reduce((s, x) => s + x.n, 0));
  const max = Math.max(1, ...totals);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(1, bars.length);
  const barW = Math.max(2, slot * 0.7);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ids = {
    wrong: `${patternId('wrong')}-${uid}`,
    skipped: `${patternId('skipped')}-${uid}`,
  };
  const wrong = outcomeFill(t, 'wrong');
  const skipped = outcomeFill(t, 'skipped');
  const font = { fontFamily: t.typography.fonts.body, fontSize: t.typography.sizes.caption, fill: t.colors.chart.axisText };

  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} testID={testID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <HatchPattern id={ids.wrong} color={wrong.patternColor} />
        <DotPattern id={ids.skipped} color={skipped.patternColor} />
      </Defs>
      {[0, max].map((v) => (
        <G key={v}>
          <Line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke={t.colors.chart.gridLine} strokeWidth={1} />
          <SvgText x={PAD.left - 4} y={y(v) + 4} textAnchor="end" {...font}>
            {String(v)}
          </SvgText>
        </G>
      ))}
      {bars.map((b, i) => {
        const x = PAD.left + i * slot + (slot - barW) / 2;
        let acc = 0;
        return (
          <G key={b.key} testID={`bar-${b.key}`}>
            {b.segments.map((s) => {
              if (s.n <= 0) return null;
              const st = outcomeFill(t, s.outcome);
              const top = y(acc + s.n);
              const h = y(acc) - top;
              acc += s.n;
              const patId = st.pattern === 'hatch' ? ids.wrong : ids.skipped;
              return (
                <G key={s.outcome} testID={`seg-${b.key}-${s.outcome}-${st.pattern}`}>
                  <Rect x={x} y={top} width={barW} height={h} fill={st.fill} stroke={st.stroke} strokeWidth={st.strokeWidth} />
                  {st.pattern !== 'none' ? <Rect x={x} y={top} width={barW} height={h} fill={`url(#${patId})`} /> : null}
                </G>
              );
            })}
            {b.label ? (
              <SvgText x={x + barW / 2} y={H - 6} textAnchor="middle" {...font}>
                {b.label}
              </SvgText>
            ) : null}
          </G>
        );
      })}
    </Svg>
  );
}
