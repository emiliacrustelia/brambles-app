// Results (PLAN §8.2), step-04 stub: the points only. Play replaces itself with this route, so
// Back goes home (§6.6). The full screen (record badge, counts, histogram, misses) is step 05.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useServices } from '@/features/services';
import { parseId, useLoad } from '@/features/useLoad';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { formatScore } from '@/ui/game/problemText';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';

export default function Results() {
  const { profileId, gameId } = useLocalSearchParams<{ profileId: string; gameId: string }>();
  const pid = parseId(profileId);
  const gid = parseId(gameId);
  const { repos } = useServices();
  const t = useTheme();
  const { data: game, loading } = useLoad(async () => (gid === null ? null : repos.games.get(gid)));

  if (pid === null || gid === null) return <Redirect href="/" />;
  if (loading) return <Screen>{null}</Screen>;
  if (game === null || game.profileId !== pid) return <Redirect href="/" />;

  const done = () => router.replace({ pathname: '/child/[profileId]', params: { profileId: String(pid) } });
  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: t.spacing.lg }}>
        <Text variant="title" accessibilityRole="header">
          {en.results.title}
        </Text>
        {game.status === 'completed' && game.score !== null ? (
          <Text size="resultPoints" testID="result-points">
            {en.results.points(formatScore(game.score), game.score)}
          </Text>
        ) : (
          <Text>{en.results.notScored}</Text>
        )}
      </View>
      <Button label={en.results.done} variant="primary" onPress={done} />
    </Screen>
  );
}
