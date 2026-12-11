// Stacked right / skipped / wrong bars per game (PLAN §8.2 Progress). Games run oldest to newest.
import { en } from '@/i18n/en';
import { ChartFrame } from './ChartFrame';
import { OutcomeLegend } from './OutcomeLegend';
import { StackedBars, type Bar } from './StackedBars';

export interface OutcomeGame {
  id: number;
  right: number;
  wrong: number;
  skipped: number;
}

export interface OutcomeBarsProps {
  /** Oldest first. */
  games: readonly OutcomeGame[];
  /** "last 10 Sprints", for the spoken summary. */
  windowText: string;
}

export function OutcomeBars({ games, windowText }: OutcomeBarsProps) {
  const every = games.length > 12 ? 5 : 1;
  const bars: Bar[] = games.map((g, i) => ({
    key: String(g.id),
    label: (i + 1) % every === 0 || i === 0 ? String(i + 1) : '',
    description: en.charts.outcomeBarLabel(i + 1, g.right, g.skipped, g.wrong),
    segments: [
      { outcome: 'right', n: g.right },
      { outcome: 'skipped', n: g.skipped },
      { outcome: 'wrong', n: g.wrong },
    ],
  }));
  const latest = games[games.length - 1];
  return (
    <ChartFrame
      testID="outcome-bars"
      title={en.charts.outcomesTitle}
      summary={en.charts.outcomesSummary(windowText, latest?.right ?? 0, latest?.skipped ?? 0, latest?.wrong ?? 0)}
      chart={<StackedBars bars={bars} />}
      legend={<OutcomeLegend />}
      table={{
        columns: [en.charts.gameColumn, en.charts.right, en.charts.skipped, en.charts.wrong],
        rows: games.map((g, i) => [en.charts.gameNumber(i + 1), String(g.right), String(g.skipped), String(g.wrong)]),
      }}
    />
  );
}
