// Progress / history (PLAN §8.2): mode tabs, points line, setup filter, outcome bars, lifetime
// totals, Versus counts, and the list of completed games, newest first.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { OutcomeBars } from '@/ui/charts/OutcomeBars';
import { PointsLine } from '@/ui/charts/PointsLine';
import { Card } from '@/ui/primitives/Card';
import { Chip } from '@/ui/primitives/Chip';
import type { Mode } from '@/engine/game/types';
import { useServices } from '@/features/services';
import { cardTitle } from '@/features/setup/setupConfig';
import { useLoad } from '@/features/useLoad';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { formatScore } from '@/ui/game/problemText';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Segmented } from '@/ui/primitives/Segmented';
import { Text } from '@/ui/primitives/Text';
import { recordMarker, rowResultText } from './historyModel';
import { lifetimeFrom, setupChipLabel, setupKeys, singleSetup, versusCounts, windowRows, windowText, type Range } from './progressModel';

export interface HistoryScreenProps {
  profileId: number;
  onBack: () => void;
  onOpen: (gameId: number) => void;
}

const MODES: readonly Mode[] = ['sprint', 'countdown', 'versus'];

export function HistoryScreen({ profileId, onBack, onOpen }: HistoryScreenProps) {
  const { repos } = useServices();
  const t = useTheme();
  const [mode, setMode] = useState<Mode>('sprint');
  const [range, setRange] = useState<Range>('last10');
  const [setup, setSetup] = useState<string | null>(null);
  const { data, loading } = useLoad(async () => {
    const lifetime = lifetimeFrom(await repos.queries.lifetimeTotals(profileId));
    const perMode = await Promise.all(
      MODES.map(async (m) => {
        const rows = await repos.queries.history(profileId, m);
        return Promise.all(rows.map(async (row) => ({ mode: m, row, game: await repos.games.get(row.id) })));
      }),
    );
    return { lifetime, items: perMode.flat() };
  });
  const modeItems = data?.items.filter((i) => i.mode === mode) ?? [];
  const keys = setupKeys(modeItems.map((i) => i.row));
  const activeSetup = setup !== null && keys.includes(setup) ? setup : null;
  const items = activeSetup === null ? modeItems : modeItems.filter((i) => i.row.config_key === activeSetup);
  const win = windowRows(
    modeItems.map((i) => i.row),
    range,
    activeSetup,
  );
  const wtext = windowText(range, win.length, mode);
  const lifetime = data?.lifetime;
  const vs = mode === 'versus' ? versusCounts(modeItems.map((i) => i.row)) : null;
  const setupTitle = (key: string) => {
    const g = modeItems.find((i) => i.row.config_key === key)?.game;
    return setupChipLabel(g ? cardTitle(g.config) : en.modes[mode], key);
  };

  return (
    <Screen scroll>
      <Text variant="title" accessibilityRole="header">
        {en.progress.title}
      </Text>
      <Segmented
        label={en.progress.modes}
        options={MODES.map((m) => ({ value: m, label: en.modes[m] }))}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setSetup(null);
        }}
      />
      {keys.length > 1 ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={en.charts.setupFilter} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs }}>
          <Chip label={en.charts.allSetups} selected={activeSetup === null} onPress={() => setSetup(null)} />
          {keys.map((k) => (
            <Chip key={k} label={setupTitle(k)} selected={activeSetup === k} onPress={() => setSetup(k)} />
          ))}
        </View>
      ) : null}
      {win.length > 0 ? (
        <>
          <Segmented
            label={en.charts.rangeLabel}
            options={[
              { value: 'last10', label: en.charts.rangeLast10 },
              { value: 'last30', label: en.charts.rangeLast30 },
              { value: 'all', label: en.charts.rangeAll },
            ]}
            value={range}
            onChange={setRange}
          />
          <PointsLine
            games={win.map((r) => ({ id: r.id, score: r.score, bestSoFar: r.best_so_far, record: r.record_state === 'new_record' }))}
            windowText={wtext}
            showBest={singleSetup(win)}
          />
          {!singleSetup(win) ? <Text variant="caption">{en.charts.bestMixed}</Text> : null}
          <OutcomeBars
            games={win.map((r) => ({ id: r.id, right: r.n_right ?? 0, wrong: r.n_wrong ?? 0, skipped: r.n_skipped ?? 0 }))}
            windowText={wtext}
          />
        </>
      ) : null}
      {lifetime && lifetime.right + lifetime.wrong + lifetime.skipped > 0 ? (
        <Card testID="lifetime-totals" accessible accessibilityLabel={`${en.charts.lifetimeTitle}: ${en.charts.lifetimeSummary(lifetime.right, lifetime.skipped, lifetime.wrong)}`}>
          <Text variant="strong" accessibilityRole="header">
            {en.charts.lifetimeTitle}
          </Text>
          <Text>{`${en.charts.iconRight} ${lifetime.right} · ${en.charts.iconSkipped} ${lifetime.skipped} · ${en.charts.iconWrong} ${lifetime.wrong}`}</Text>
        </Card>
      ) : null}
      {vs && vs.win + vs.loss + vs.tie > 0 ? (
        <Card testID="versus-counts" accessible accessibilityLabel={`${en.charts.versusTitle}: ${vs.win} ${en.charts.versusWins}, ${vs.loss} ${en.charts.versusLosses}, ${vs.tie} ${en.charts.versusTies}`}>
          <Text variant="strong" accessibilityRole="header">
            {en.charts.versusTitle}
          </Text>
          <Text>{`${en.charts.versusWins} ${vs.win} · ${en.charts.versusLosses} ${vs.loss} · ${en.charts.versusTies} ${vs.tie}`}</Text>
          {modeItems.length >= 50 ? <Text variant="caption">{en.charts.versusLast50}</Text> : null}
        </Card>
      ) : null}
      {!loading && items.length === 0 ? <Text testID="history-empty">{en.progress.empty(en.modes[mode])}</Text> : null}
      {items.map(({ row, game }) => {
        const title = game ? cardTitle(game.config) : en.modes[mode];
        const when = new Date(row.started_at).toLocaleDateString();
        const points = en.results.points(formatScore(row.score), row.score);
        const marker = recordMarker(row.record_state);
        const result = rowResultText(row.versus_result);
        return (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            accessibilityLabel={en.progress.openGame(title, when, points)}
            onPress={() => onOpen(row.id)}
            style={{
              minHeight: t.layout.minTapTarget,
              padding: t.spacing.md,
              gap: t.spacing.xs,
              borderRadius: t.radii.md,
              borderWidth: t.borderWidths.control,
              borderColor: t.colors.border,
              backgroundColor: t.colors.surface,
            }}
          >
            <Text variant="strong">{title}</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: t.spacing.sm }}>
              <Text variant="caption">{when}</Text>
              <Text>{points}</Text>
            </View>
            {marker || result ? <Text variant="caption">{[marker, result].filter(Boolean).join(' · ')}</Text> : null}
          </Pressable>
        );
      })}
      <Button label={en.progress.back} variant="quiet" onPress={onBack} />
    </Screen>
  );
}
