// Profile picker (§8.2). 0 profiles → Welcome; exactly 1 → that child's home.
import { Redirect, router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '@/features/_placeholders/theme';
import { Button, Heading, Screen } from '@/features/_placeholders/ui';
import { useServices } from '@/features/services';
import { colourHex, colourName, glyphChar, glyphName } from '@/features/profiles/palette';
import { useLoad } from '@/features/useLoad';
import { en } from '@/i18n/en';

export default function ProfilePicker() {
  const t = useTheme();
  const { repos, appStore } = useServices();
  const { data: profiles } = useLoad(() => repos.profiles.list());

  if (profiles === null) return <Screen>{null}</Screen>;
  if (profiles.length === 0) return <Redirect href="/welcome" />;
  if (profiles.length === 1) {
    return <Redirect href={{ pathname: '/child/[profileId]', params: { profileId: String(profiles[0].id) } }} />;
  }

  return (
    <Screen>
      <Heading>{en.picker.title}</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }}>
        {profiles.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={en.picker.tileLabel(p.nickname, colourName(p.colour), glyphName(p.glyph))}
            onPress={() => {
              appStore.getState().setActiveProfile(p.id);
              // Best effort: a missed write only loses the startup hint (§8.2 Startup).
              repos.settings.set('last_profile_id', p.id).catch(() => undefined);
              router.push({ pathname: '/child/[profileId]', params: { profileId: String(p.id) } });
            }}
            style={{
              width: '47%',
              minHeight: t.layout.minTapTarget * 2.5,
              borderRadius: t.radii.card,
              borderWidth: t.borderWidths.outline,
              borderColor: t.colors.outline,
              backgroundColor: colourHex(p.colour),
              alignItems: 'center',
              justifyContent: 'center',
              gap: t.spacing.xs,
            }}
          >
            <Text style={{ fontSize: t.typography.sizes.scoreHud * 1.5, color: t.colors.text }}>
              {glyphChar(p.glyph)}
            </Text>
            <Text style={{ fontSize: t.typography.sizes.title, color: t.colors.text }}>{p.nickname}</Text>
          </Pressable>
        ))}
      </View>
      <Button
        label={en.picker.grownUps}
        secondary
        onPress={() => router.push({ pathname: '/gate', params: { returnTo: '/parent' } })}
      />
    </Screen>
  );
}
