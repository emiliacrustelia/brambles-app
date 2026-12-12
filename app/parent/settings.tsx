// Parent settings (§8.2): haptics per child, app version, Lock. Sound arrives with Increment 3.
import { router } from 'expo-router';
import { useServices } from '@/features/services';
import { appVersion } from '@/features/appVersion';
import { useLoad } from '@/features/useLoad';
import { en } from '@/i18n/en';
import { Button } from '@/ui/primitives/Button';
import { Screen } from '@/ui/primitives/Screen';
import { Text } from '@/ui/primitives/Text';
import { Toggle } from '@/ui/primitives/Toggle';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function ParentSettings() {
  const { repos, appStore } = useServices();
  const { data: profiles, reload } = useLoad(() => repos.profiles.list());

  return (
    <Screen plain scroll>
      <Text variant="title" accessibilityRole="header">
        {en.settings.title}
      </Text>
      {profiles?.length === 0 ? <Text tone="textMuted">{en.settings.noChildren}</Text> : null}
      {profiles?.map((p) => (
        <Toggle
          key={p.id}
          label={en.settings.haptics(p.nickname)}
          value={p.hapticsOn}
          onValueChange={async (on) => {
            await repos.profiles.update(p.id, { hapticsOn: on });
            reload();
          }}
        />
      ))}
      <Text tone="textMuted">{`${en.settings.version}: ${appVersion()}`}</Text>
      <Button
        label={en.settings.lock}
        onPress={() => {
          appStore.getState().lock();
          router.replace('/');
        }}
      />
    </Screen>
  );
}
