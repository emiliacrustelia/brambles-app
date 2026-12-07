// Edit a child. Theme, sound, Reset progress and Delete profile arrive in Increments 3 and 4.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/features/_placeholders/ui';
import { getServices } from '@/features/_placeholders/services';
import { ProfileForm } from '@/features/profiles/ProfileForm';
import { parseId, useLoad } from '@/features/useLoad';

export default function EditProfile() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const id = parseId(profileId);
  const { repos } = getServices();
  const { data: profile, loading } = useLoad(async () => (id === null ? null : repos.profiles.get(id)));

  if (id === null) return <Redirect href="/" />;
  if (loading) return <Screen>{null}</Screen>;
  if (profile === null) return <Redirect href="/" />;

  return (
    <Screen>
      <ProfileForm
        initial={profile}
        onCancel={() => router.back()}
        onSubmit={(v) =>
          repos.profiles.update(profile.id, {
            nickname: v.nickname,
            colour: v.colour,
            glyph: v.glyph,
            hapticsOn: v.hapticsOn,
          })
        }
        onDone={() => router.back()}
      />
    </Screen>
  );
}
