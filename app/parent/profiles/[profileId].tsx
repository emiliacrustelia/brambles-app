// Edit a child (nickname, colour, shape, vibration, sound, theme), Reset progress and Delete profile (step-up, hold to confirm).
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Screen } from '@/ui/primitives/Screen';
import { useServices } from '@/features/services';
import { ProfileDanger } from '@/features/profiles/ProfileDanger';
import { ProfileForm } from '@/features/profiles/ProfileForm';
import { parseId, useLoad } from '@/features/useLoad';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function EditProfile() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const id = parseId(profileId);
  const { repos } = useServices();
  const { data: profile, loading } = useLoad(async () => (id === null ? null : repos.profiles.get(id)));

  if (id === null) return <Redirect href="/" />;
  if (loading) return <Screen plain>{null}</Screen>;
  if (profile === null) return <Redirect href="/" />;

  return (
    <Screen plain scroll>
      <ProfileForm
        initial={profile}
        onCancel={() => router.back()}
        onChangeTheme={() => router.push({ pathname: '/child/[profileId]/themes', params: { profileId: String(profile.id) } })}
        onSubmit={(v) =>
          repos.profiles.update(profile.id, {
            nickname: v.nickname,
            colour: v.colour,
            glyph: v.glyph,
            hapticsOn: v.hapticsOn,
            soundOn: v.soundOn,
          })
        }
        onDone={() => router.back()}
      />
      <ProfileDanger profile={profile} onDeleted={() => router.replace('/parent')} />
    </Screen>
  );
}
