// History (PLAN §8.2, Increment 1): mode tabs and the list of completed games, newest first.
// Charts, totals and filters arrive in Increment 2.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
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
  const { data, loading } = useLoad(async () => {
    const perMode = await Promise.all(
      MODES.map(async (m) => {
        const rows = await repos.queries.history(profileId, m);
        return Promise.all(rows.map(async (row) => ({ mode: m, row, game: await repos.games.get(row.id) })));
      }),
    );
    return perMode.flat();
  });
  const items = data?.filter((i) => i.mode === mode) ?? [];

  return (
    <Screen scroll>
      <Text variant="title" accessibilityRole="header">
        {en.progress.title}
      </Text>
      <Segmented
        label={en.progress.modes}
        options={MODES.map((m) => ({ value: m, label: en.modes[m] }))}
        value={mode}
        onChange={setMode}
      />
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
