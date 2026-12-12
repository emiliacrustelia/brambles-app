// Add a child (A22: at most 8). The first child ends onboarding and goes straight to setup.
import { router } from 'expo-router';
import { Screen } from '@/ui/primitives/Screen';
import { useServices } from '@/features/services';
import { ProfileForm } from '@/features/profiles/ProfileForm';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function NewProfile() {
  const { repos } = useServices();
  return (
    <Screen plain scroll>
      <ProfileForm
        onCancel={() => router.back()}
        onSubmit={async (v) => {
          const created = await repos.profiles.create({ nickname: v.nickname, colour: v.colour, glyph: v.glyph });
          if (!created.ok) return created;
          // `create` uses the defaults (haptics on, sound off); store the form's choices if they differ.
          if (!v.hapticsOn || v.soundOn) {
            return repos.profiles.update(created.profile.id, { hapticsOn: v.hapticsOn, soundOn: v.soundOn });
          }
          return created;
        }}
        onDone={async (profile) => {
          const first = (await repos.profiles.list()).length === 1;
          if (first) await repos.settings.set('onboarding_done', true);
          const params = { profileId: String(profile.id) };
          if (first) router.replace({ pathname: '/parent/setup/[profileId]', params });
          else router.back();
        }}
      />
    </Screen>
  );
}
