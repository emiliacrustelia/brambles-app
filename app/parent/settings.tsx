// Parent settings (§8.2): haptics per child, app version, Lock. Sound arrives with Increment 3.
import { router } from 'expo-router';
import { Switch, View } from 'react-native';
import { useTheme } from '@/features/_placeholders/theme';
import { Body, Button, Heading, Screen } from '@/features/_placeholders/ui';
import { getServices } from '@/features/_placeholders/services';
import { appVersion } from '@/features/appVersion';
import { useLoad } from '@/features/useLoad';
import { en } from '@/i18n/en';

export default function ParentSettings() {
  const t = useTheme();
  const { repos, appStore } = getServices();
  const { data: profiles, reload } = useLoad(() => repos.profiles.list());

  return (
    <Screen>
      <Heading>{en.settings.title}</Heading>
      {profiles?.length === 0 ? <Body muted>{en.settings.noChildren}</Body> : null}
      {profiles?.map((p) => (
        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Body>{en.settings.haptics(p.nickname)}</Body>
          <Switch
            accessibilityLabel={en.settings.haptics(p.nickname)}
            value={p.hapticsOn}
            style={{ minHeight: t.layout.minTapTarget }}
            onValueChange={async (on) => {
              await repos.profiles.update(p.id, { hapticsOn: on });
              reload();
            }}
          />
        </View>
      ))}
      <Body muted>{`${en.settings.version}: ${appVersion()}`}</Body>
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
