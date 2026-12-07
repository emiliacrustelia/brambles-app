// Add a child (A22: at most 8). The first child ends onboarding and goes straight to setup.
import { router } from 'expo-router';
import { Screen } from '@/features/_placeholders/ui';
import { getServices } from '@/features/_placeholders/services';
import { ProfileForm } from '@/features/profiles/ProfileForm';

export default function NewProfile() {
  const { repos } = getServices();
  return (
    <Screen>
      <ProfileForm
        onCancel={() => router.back()}
        onSubmit={async (v) => {
          const created = await repos.profiles.create({ nickname: v.nickname, colour: v.colour, glyph: v.glyph });
          if (!created.ok) return created;
          if (!v.hapticsOn) return repos.profiles.update(created.profile.id, { hapticsOn: false });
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
