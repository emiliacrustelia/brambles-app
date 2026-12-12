import { router } from 'expo-router';
import { useServices } from '@/features/services';
import { glyphChar } from '@/features/profiles/palette';
import { useLoad } from '@/features/useLoad';
import { en } from '@/i18n/en';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function Profiles() {
  const { repos } = useServices();
  const { data: profiles } = useLoad(() => repos.profiles.list());
  return (
    <Screen plain scroll>
      <Text variant="title" accessibilityRole="header">
        {en.parent.childList}
      </Text>
      {profiles?.length === 0 ? <Text tone="textMuted">{en.settings.noChildren}</Text> : null}
      {profiles?.map((p) => (
        <Button
          key={p.id}
          label={`${glyphChar(p.glyph)} ${p.nickname}`}
          accessibilityLabel={`${en.parent.edit}, ${p.nickname}`}
          onPress={() => router.push({ pathname: '/parent/profiles/[profileId]', params: { profileId: String(p.id) } })}
        />
      ))}
    </Screen>
  );
}
