// Theme picker route (PLAN §8.2): inside the child layout's ThemeProvider, so a choice re-themes
// this screen at once. Also reachable from profile edit.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import { log } from '@/platform/log';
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
  const scheme = useColorScheme();
  const [local, setLocal] = useState<{ themePref: ThemePref; lightTheme: LightThemeId } | null>(null);
  const [saving, setSaving] = useState(false);
  // A ref, because two taps in one frame both see the same `saving` state.
  const inFlight = useRef(false);

  if (id === null) return <Redirect href="/" />;
  if (loading) return <Screen plain>{null}</Screen>;
  if (profile === null) return <Redirect href="/" />;

  const current = local ?? { themePref: profile.themePref, lightTheme: profile.lightTheme };
  // One save at a time; a failure is logged by code only and the screen keeps what it showed.
  const choose = async (choice: ThemeChoice) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const result = await saveThemeChoice(services, { id, soundOn: profile.soundOn, ...current }, choice, scheme);
      if (result.ok) setLocal({ themePref: result.themePref, lightTheme: result.lightTheme });
      else log('warn', result.code);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return (
    <Screen scroll>
      <ThemePicker
        pref={current.themePref}
        lightTheme={current.lightTheme}
        colorScheme={scheme}
        busy={saving}
        onPick={(pref) => void choose({ kind: 'pref', pref })}
        onPickLight={(light) => void choose({ kind: 'light', light })}
        onBack={() => router.back()}
      />
    </Screen>
  );
}
