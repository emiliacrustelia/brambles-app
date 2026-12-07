// Parent dashboard (§8.2). Progress and Data rows arrive in later increments.
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { useTheme } from '@/features/_placeholders/theme';
import { Body, Button, Heading, Screen } from '@/features/_placeholders/ui';
import { getServices } from '@/features/_placeholders/services';
import { glyphChar, colourHex } from '@/features/profiles/palette';
import { useLoad } from '@/features/useLoad';
import { parent } from '@/i18n/en';

const MAX_PROFILES = 8;

export default function ParentDashboard() {
  const t = useTheme();
  const { repos, appStore } = getServices();
  const { data: profiles } = useLoad(() => repos.profiles.list());
  if (profiles === null) return <Screen>{null}</Screen>;
  const atLimit = profiles.length >= MAX_PROFILES;

  return (
    <Screen>
      <Heading>{parent.title}</Heading>
      {profiles.length === 0 ? (
        <Button label={parent.addFirst} onPress={() => router.push('/parent/profiles/new')} />
      ) : (
        <View style={{ gap: t.spacing.md }}>
          {profiles.map((p) => (
            <View
              key={p.id}
              style={{
                gap: t.spacing.sm,
                padding: t.spacing.md,
                borderRadius: t.radii.card,
                borderWidth: t.borderWidths.hairline,
                borderColor: t.colors.border,
                backgroundColor: t.colors.surface,
              }}
            >
              <Text style={{ fontSize: t.typography.sizes.title, color: t.colors.text }}>
                <Text style={{ color: colourHex(p.colour) }}>{glyphChar(p.glyph)}</Text> {p.nickname}
              </Text>
              <View style={{ flexDirection: 'row', gap: t.spacing.sm }}>
                <Button
                  label={parent.newGame}
                  accessibilityLabel={`${parent.newGame}, ${p.nickname}`}
                  onPress={() =>
                    router.push({ pathname: '/parent/setup/[profileId]', params: { profileId: String(p.id) } })
                  }
                />
                <Button
                  label={parent.edit}
                  accessibilityLabel={`${parent.edit}, ${p.nickname}`}
                  secondary
                  onPress={() =>
                    router.push({ pathname: '/parent/profiles/[profileId]', params: { profileId: String(p.id) } })
                  }
                />
              </View>
            </View>
          ))}
        </View>
      )}
      {profiles.length > 0 ? (
        <>
          <Button
            label={parent.addChild}
            secondary
            disabled={atLimit}
            onPress={() => router.push('/parent/profiles/new')}
          />
          {atLimit ? <Body muted>{parent.limitReached}</Body> : null}
        </>
      ) : null}
      <Button label={parent.settings} secondary onPress={() => router.push('/parent/settings')} />
      <Button
        label={parent.lock}
        secondary
        onPress={() => {
          appStore.getState().lock();
          router.replace('/');
        }}
      />
    </Screen>
  );
}
