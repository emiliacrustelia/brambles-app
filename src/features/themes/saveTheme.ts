// Saving a theme choice (PLAN §8.2, §9.4): writes `theme_pref`, writes `light_theme` only from the
// Light look row, tells the child layout to re-read, and swaps the preloaded sound set. No score,
// record or statistic is read or written.
import type { Profile } from '@/db/types';
import type { Services } from '@/features/services';
import { BUILT_THEMES, resolveTheme } from '@/theme/resolveTheme';
import { getTheme } from '@/theme/themes';
import type { ColorSchemeName, LightThemeId, ThemePref } from '@/theme/types';
import { AppError, type ErrorCode } from '@/errors/codes';
import { notifyProfileThemeSaved } from './themeSync';

export type ThemeChoice = { kind: 'pref'; pref: ThemePref } | { kind: 'light'; light: LightThemeId };

/** The profile as it will be after the choice; callers show it without waiting for a reload. */
export function applyChoice(profile: Pick<Profile, 'themePref' | 'lightTheme'>, choice: ThemeChoice) {
  return choice.kind === 'pref'
    ? { themePref: choice.pref, lightTheme: profile.lightTheme }
    : { themePref: profile.themePref, lightTheme: choice.light };
}

export type SaveThemeResult =
  | { readonly ok: true; readonly themePref: ThemePref; readonly lightTheme: LightThemeId }
  | { readonly ok: false; readonly code: ErrorCode };

/**
 * Saves a choice. On success only: tells the child layout to re-read and, when the child has sound
 * on (`sound_on`, S20), starts loading the resolved theme's set without waiting for it (C8 v3:
 * preload never throws and is idempotent). A refused or failed write returns a typed code and
 * changes nothing else.
 */
export async function saveThemeChoice(
  services: Pick<Services, 'repos' | 'platform'>,
  profile: Pick<Profile, 'id' | 'themePref' | 'lightTheme' | 'soundOn'>,
  choice: ThemeChoice,
  colorScheme: ColorSchemeName,
): Promise<SaveThemeResult> {
  const next = applyChoice(profile, choice);
  const patch = choice.kind === 'pref' ? { themePref: choice.pref } : { lightTheme: choice.light };
  try {
    const written = await services.repos.profiles.update(profile.id, patch);
    // A theme patch has no nickname, so a refusal means the profile is gone or the row is bad.
    if (!written.ok) return { ok: false, code: 'DB_INTEGRITY' };
  } catch (e) {
    return { ok: false, code: e instanceof AppError ? e.code : 'DB_WRITE_FAILED' };
  }
  notifyProfileThemeSaved();
  if (profile.soundOn) {
    const resolved = getTheme(resolveTheme(next.themePref, next.lightTheme, colorScheme, BUILT_THEMES));
    void services.platform.sound.preload(resolved.feedback.sound.set);
  }
  return { ok: true, ...next };
}
