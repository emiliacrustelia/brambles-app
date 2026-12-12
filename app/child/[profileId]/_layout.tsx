// Child area (§9.4, A35): every child screen renders inside 03c's ThemeProvider for this profile
// (theme_pref, light_theme). Parent screens keep the default theme. Reloaded on focus, so a theme
// changed in the parent area applies on return.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useServices } from '@/features/services';
import { onProfileThemeSaved } from '@/features/themes/themeSync';
import { parseId, useLoad } from '@/features/useLoad';
import { ThemeProvider } from '@/theme/ThemeProvider';
export { RouteErrorBoundary as ErrorBoundary } from '@/diagnostics/RouteErrorBoundary';

export default function ChildLayout() {
  const { profileId } = useLocalSearchParams<{ profileId: string }>();
  const id = parseId(profileId);
  const { repos } = useServices();
  const { data: profile, loading, reload } = useLoad(async () => (id === null ? null : repos.profiles.get(id)));

  // The picker saved a theme: re-read the profile so the provider updates at once (§9.4).
  useEffect(() => onProfileThemeSaved(reload), [reload]);

  // A brief blank while the profile loads; an unknown profile falls through to the defaults and
  // the child home redirects to the picker.
  if (loading) return null;
  return (
    <ThemeProvider pref={profile?.themePref ?? 'auto'} lightTheme={profile?.lightTheme ?? 'sunnySquares'}>
      <Stack screenOptions={{ headerShown: false }} />
    </ThemeProvider>
  );
}
