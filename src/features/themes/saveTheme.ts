// Saving a theme choice (PLAN §8.2, §9.4): writes `theme_pref`, writes `light_theme` only from the
// Light look row, tells the child layout to re-read, and swaps the preloaded sound set. No score,
// record or statistic is read or written.
import type { Profile } from '@/db/types';
import type { Services } from '@/features/services';
import { BUILT_THEMES, resolveTheme } from '@/theme/resolveTheme';
import { getTheme } from '@/theme/themes';
import type { ColorSchemeName, LightThemeId, ThemePref } from '@/theme/types';
import { notifyProfileThemeSaved } from './themeSync';

export type ThemeChoice = { kind: 'pref'; pref: ThemePref } | { kind: 'light'; light: LightThemeId };

/** The profile as it will be after the choice; callers show it without waiting for a reload. */
export function applyChoice(profile: Pick<Profile, 'themePref' | 'lightTheme'>, choice: ThemeChoice) {
  return choice.kind === 'pref'
    ? { themePref: choice.pref, lightTheme: profile.lightTheme }
    : { themePref: profile.themePref, lightTheme: choice.light };
}

export async function saveThemeChoice(
  services: Pick<Services, 'repos' | 'platform'>,
  profile: Pick<Profile, 'id' | 'themePref' | 'lightTheme'>,
  choice: ThemeChoice,
  colorScheme: ColorSchemeName,
): Promise<{ themePref: ThemePref; lightTheme: LightThemeId }> {
  const next = applyChoice(profile, choice);
  const patch = choice.kind === 'pref' ? { themePref: choice.pref } : { lightTheme: choice.light };
  await services.repos.profiles.update(profile.id, patch);
  notifyProfileThemeSaved();
  const resolved = getTheme(resolveTheme(next.themePref, next.lightTheme, colorScheme, BUILT_THEMES));
  // preload never throws and is idempotent for the set already loaded (C8 v3).
  await services.platform.sound.preload(resolved.feedback.sound.set);
  return next;
}
