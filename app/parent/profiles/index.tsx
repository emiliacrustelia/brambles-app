import { router } from 'expo-router';
import { Body, Button, Heading, Screen } from '@/features/_placeholders/ui';
import { getServices } from '@/features/_placeholders/services';
import { glyphChar } from '@/features/profiles/palette';
import { useLoad } from '@/features/useLoad';
import { en } from '@/i18n/en';

export default function Profiles() {
  const { repos } = getServices();
  const { data: profiles } = useLoad(() => repos.profiles.list());
  return (
    <Screen>
      <Heading>{en.parent.childList}</Heading>
      {profiles?.length === 0 ? <Body muted>{en.settings.noChildren}</Body> : null}
      {profiles?.map((p) => (
        <Button
          key={p.id}
          secondary
          label={`${glyphChar(p.glyph)} ${p.nickname}`}
          accessibilityLabel={`${en.parent.edit}, ${p.nickname}`}
          onPress={() => router.push({ pathname: '/parent/profiles/[profileId]', params: { profileId: String(p.id) } })}
        />
      ))}
    </Screen>
  );
}
