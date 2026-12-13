// Parent dashboard (§8.2). The Progress row arrives in a later increment.
import { router } from 'expo-router';
import { View } from 'react-native';
import { useServices } from '@/features/services';
import { glyphChar, colourHex } from '@/features/profiles/palette';
import { useLoad } from '@/features/useLoad';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

const MAX_PROFILES = 8;

export default function ParentDashboard() {
  const t = useTheme();
  const { repos, appStore } = useServices();
  const { data: profiles } = useLoad(() => repos.profiles.list());
  if (profiles === null) return <Screen plain>{null}</Screen>;
  const atLimit = profiles.length >= MAX_PROFILES;

  return (
    <Screen plain scroll>
      <Text variant="title" accessibilityRole="header" testID="parent-title">
        {en.parent.title}
      </Text>
      {profiles.length === 0 ? (
        <Button testID="parent-add-first" label={en.parent.addFirst} variant="primary" onPress={() => router.push('/parent/profiles/new')} />
      ) : (
        <View style={{ gap: t.spacing.md }}>
          {profiles.map((p) => (
            <Card key={p.id}>
              <Text variant="title">
                <Text variant="title" style={{ color: colourHex(p.colour) }}>
                  {glyphChar(p.glyph)}
                </Text>{' '}
                {p.nickname}
              </Text>
              <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
                <Button
                  testID={`parent-new-game-${p.id}`}
                  label={en.parent.newGame}
                  accessibilityLabel={`${en.parent.newGame}, ${p.nickname}`}
                  onPress={() =>
                    router.push({ pathname: '/parent/setup/[profileId]', params: { profileId: String(p.id) } })
                  }
                />
                <Button
                  testID={`parent-edit-${p.id}`}
                  label={en.parent.edit}
                  accessibilityLabel={`${en.parent.edit}, ${p.nickname}`}
                  onPress={() =>
                    router.push({ pathname: '/parent/profiles/[profileId]', params: { profileId: String(p.id) } })
                  }
                />
              </View>
            </Card>
          ))}
        </View>
      )}
      {profiles.length > 0 ? (
        <>
          <Button
            testID="parent-add-child"
            label={en.parent.addChild}
            disabled={atLimit}
            onPress={() => router.push('/parent/profiles/new')}
          />
          {atLimit ? <Text tone="textMuted">{en.parent.limitReached}</Text> : null}
        </>
      ) : null}
      <Button testID="parent-settings" label={en.parent.settings} onPress={() => router.push('/parent/settings')} />
      <Button testID="parent-data" label={en.parent.data} onPress={() => router.push('/parent/data')} />
      <Button testID="parent-privacy" label={en.parent.privacy} onPress={() => router.push('/parent/privacy')} />
      <Button testID="parent-diagnostics" label={en.diagnostics.title} onPress={() => router.push('/parent/diagnostics')} />
      <Button
        testID="parent-lock"
        label={en.parent.lock}
        variant="quiet"
        onPress={() => {
          appStore.getState().lock();
          router.replace('/');
        }}
      />
    </Screen>
  );
}
