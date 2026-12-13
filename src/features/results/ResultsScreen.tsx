// Results (PLAN §8.2, §10.2): points, record badge, Versus line, counts, slowest 10, skipped or
// wrong, actions. Calm: no red, no confetti. Opened from history it shows Back only.
import { Appearance, View } from 'react-native';
import { appVersion } from '@/features/appVersion';
import { startSession } from '@/features/play/startSession';
import { useServices, type Services } from '@/features/services';
import { useLoad } from '@/features/useLoad';
import type { Game } from '@/db/types';
import { buildHistogram, histogramSpec } from '@/engine/histogram';
import { en } from '@/i18n/en';
import { Histogram } from '@/ui/charts/Histogram';
import { useTheme } from '@/theme/useTheme';
import { formatScore } from '@/ui/game/problemText';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';
import { useLargeText } from '@/ui/primitives/useLargeText';
import { OpponentBadge } from '@/ui/variants/OpponentBadge';
import { countsFrom, factText, missText, outcomeIcon, recordText, slowTimeText, versusText } from './resultsModel';

export interface ResultsScreenProps {
  game: Game;
  fromHistory: boolean;
  onDone: () => void;
  onBack: () => void;
  onPlayAgain: (cardId: number) => void;
  /** Opens the fact map; the button shows only when given. */
  onFactMap?: () => void;
}

/** Whether `game` is the profile's earliest completed game that ended below zero (explained once). */
export async function isFirstNegativeGame(repos: Services['repos'], game: Game): Promise<boolean> {
  if (game.status !== 'completed' || game.score === null || game.score >= 0) return false;
  const all = await Promise.all((['sprint', 'countdown', 'versus'] as const).map((m) => repos.queries.history(game.profileId, m)));
  return !all
    .flat()
    .some((g) => g.score < 0 && g.id !== game.id && (g.started_at < game.startedAt || (g.started_at === game.startedAt && g.id < game.id)));
}

/** The Play again action: starts the same card (A2). Returns the new game id, or null if the card is gone. */
export async function playAgain(services: Services, cardId: number): Promise<number | null> {
  const card = await services.repos.cards.get(cardId);
  if (card === null) return null;
  services.appStore.getState().setActiveProfile(card.profileId);
  return startSession(services, card, { appVersion: appVersion(), colorScheme: Appearance.getColorScheme() });
}

export function ResultsScreen({ game, fromHistory, onDone, onBack, onPlayAgain, onFactMap }: ResultsScreenProps) {
  const { repos } = useServices();
  const t = useTheme();
  const largeText = useLargeText();
  const completed = game.status === 'completed' && game.score !== null;
  const { data } = useLoad(async () => {
    if (!completed) return null;
    const spec = histogramSpec(game.config.mode === 'countdown' ? { mode: 'countdown', perProblemSec: game.config.perProblemSec } : { mode: game.config.mode });
    const [summary, slowest, misses, firstNegative, histRows] = await Promise.all([
      repos.queries.resultsSummary(game.id),
      repos.queries.slowest(game.id),
      repos.queries.misses(game.id),
      fromHistory ? Promise.resolve(false) : isFirstNegativeGame(repos, game),
      repos.queries.timeHistogram(game.id, spec.binMs, spec.lastBin),
    ]);
    return { counts: countsFrom(summary), slowest, misses, firstNegative, bins: buildHistogram(spec, histRows) };
  });

  const actions = fromHistory ? (
    <Button label={en.results.back} variant="primary" onPress={onBack} />
  ) : (
    <View style={{ gap: t.spacing.sm }}>
      {game.cardId !== null ? (
        <Button testID="results-play-again" label={en.results.playAgain} variant="primary" onPress={() => onPlayAgain(game.cardId as number)} />
      ) : null}
      {onFactMap ? <Button testID="results-fact-map" label={en.charts.factMap} variant="secondary" onPress={onFactMap} /> : null}
      <Button testID="results-done" label={en.results.done} variant={game.cardId !== null ? 'secondary' : 'primary'} onPress={onDone} />
    </View>
  );

  if (!completed) {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: t.spacing.lg }}>
          <Text variant="title" accessibilityRole="header">
            {en.results.title}
          </Text>
          <Text>{en.results.notScored}</Text>
        </View>
        {fromHistory ? actions : <Button label={en.results.done} variant="primary" onPress={onDone} />}
      </Screen>
    );
  }

  const score = game.score as number;
  const record = recordText(game);
  const versus = versusText(game, t.variants.opponent.name);
  const counts = data?.counts;

  return (
    <Screen scroll>
      <Text variant="title" accessibilityRole="header" testID="results-title">
        {en.results.title}
      </Text>
      <View style={{ alignItems: 'center', gap: t.spacing.sm }}>
        <Text size="resultPoints" testID="result-points">
          {en.results.points(formatScore(score), score)}
        </Text>
        {record ? (
          <View
            accessible
            accessibilityLabel={record}
            testID="record-badge"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: t.spacing.xs,
              paddingHorizontal: t.spacing.md,
              paddingVertical: t.spacing.xs,
              minHeight: t.layout.minTapTarget,
              borderRadius: t.radii.md,
              borderWidth: t.borderWidths.control,
              borderColor: t.colors.border,
              backgroundColor: t.colors.highlight,
            }}
          >
            <Text variant="strong" importantForAccessibility="no" accessibilityElementsHidden>
              ★
            </Text>
            <Text variant="strong">{record}</Text>
          </View>
        ) : null}
        {versus ? (
          <View style={{ alignItems: 'center', gap: t.spacing.xs }}>
            <OpponentBadge context="results" />
            <Text variant="strong" testID="versus-line">
              {versus}
            </Text>
          </View>
        ) : null}
      </View>
      {data?.firstNegative ? <Text testID="negative-note">{en.results.negativeExplained}</Text> : null}

      {counts && counts.total === 0 ? <Text testID="none-answered">{en.results.noneAnswered}</Text> : null}
      {counts ? (
        <Card>
          <View
            testID="results-counts"
            // Large text: two per row, so no label breaks mid-word ("Accurac / y" at 200%).
            style={largeText ? { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.spacing.md } : { flexDirection: 'row', justifyContent: 'space-between' }}
          >
            <Stat icon="✓" label={en.results.right} value={String(counts.right)} />
            <Stat
              icon="↷"
              label={en.results.skipped}
              value={String(counts.skipped)}
              note={counts.ranOut > 0 ? en.results.ranOut(counts.ranOut) : undefined}
            />
            <Stat icon="✕" label={en.results.wrong} value={String(counts.wrong)} />
            <Stat label={en.results.accuracy} value={en.results.accuracyValue(counts.accuracyPct)} />
          </View>
        </Card>
      ) : null}

      {counts && counts.total > 0 ? (
        <>
          {data ? (
            <Card>
              <Histogram bins={data.bins} />
            </Card>
          ) : null}
          <Card>
            <Text variant="strong" accessibilityRole="header">
              {en.results.slowest}
            </Text>
            {data?.slowest.map((r) => {
              const o = outcomeIcon(r.outcome);
              return (
                <View
                  key={r.seq}
                  accessible
                  accessibilityLabel={`${factText(r)}, ${slowTimeText(r)}, ${o.label}`}
                  style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <Text>{factText(r)}</Text>
                  <Text>{slowTimeText(r)}</Text>
                  <Text>{o.icon}</Text>
                </View>
              );
            })}
          </Card>
          <Card>
            <Text variant="strong" accessibilityRole="header">
              {en.results.missed}
            </Text>
            {data && data.misses.length === 0 ? <Text testID="nothing-missed">{en.results.nothingMissed}</Text> : null}
            {data?.misses.map((r) => (
              <Text key={r.seq}>{missText(r)}</Text>
            ))}
          </Card>
        </>
      ) : null}
      {actions}
    </Screen>
  );
}

function Stat({ icon, label, value, note }: { icon?: string; label: string; value: string; note?: string }) {
  const t = useTheme();
  const largeText = useLargeText();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}${note ? `, ${note}` : ''}`}
      style={{ alignItems: 'center', gap: t.spacing.xs, ...(largeText ? { width: '50%' } : { flex: 1 }) }}
    >
      <Text variant="title">{icon ? `${icon} ${value}` : value}</Text>
      <Text variant="caption">{label}</Text>
      {note ? <Text variant="caption">{note}</Text> : null}
    </View>
  );
}
