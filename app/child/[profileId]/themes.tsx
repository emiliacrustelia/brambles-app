// Theme picker route (PLAN §8.2): inside the child layout's ThemeProvider, so a choice re-themes
// this screen at once. Also reachable from profile edit.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Appearance } from 'react-native';
import { Screen } from '@/ui/primitives/Screen';
import { useServices } from '@/features/services';
import { ThemePicker } from '@/features/themes/ThemePicker';
import { saveThemeChoice, type ThemeChoice } from '@/features/themes/saveTheme';
import { parseId, useLoad } from '@/features/useLoad';
import { CalmErrorFallback } from '@/features/themes/CalmErrorFallback';
import type { LightThemeId, ThemePref } from '@/theme/types';

export function ErrorBoundary() {
  return <CalmErrorFallback />;
}

export default function ThemePickerScreen() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const id = parseId(profileId);
  const services = useServices();
  const { data: profile, loading } = useLoad(async () => (id === null ? null : services.repos.profiles.get(id)));
  const [local, setLocal] = useState<{ themePref: ThemePref; lightTheme: LightThemeId } | null>(null);

  if (id === null) return <Redirect href="/" />;
  if (loading) return <Screen plain>{null}</Screen>;
  if (profile === null) return <Redirect href="/" />;

  const current = local ?? { themePref: profile.themePref, lightTheme: profile.lightTheme };
  const choose = async (choice: ThemeChoice) => {
    const next = await saveThemeChoice(services, { id, ...current }, choice, Appearance.getColorScheme());
    setLocal(next);
  };

  return (
    <Screen scroll>
      <ThemePicker
        pref={current.themePref}
        lightTheme={current.lightTheme}
        colorScheme={Appearance.getColorScheme()}
        onPick={(pref) => void choose({ kind: 'pref', pref })}
        onPickLight={(light) => void choose({ kind: 'light', light })}
        onBack={() => router.back()}
      />
    </Screen>
  );
}
