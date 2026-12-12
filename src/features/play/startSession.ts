// Starts a game from a card (PLAN §6.5, §8.2, A2, A35): resolves the profile's theme once and
// freezes it for the game, inserts the in_progress row (random 32-bit seed from expo-crypto),
// then begins the live session with the theme's wrong-answer hold and the profile's sound and
// haptics switches. The play screen sends START when it is on screen.
import type { ColorSchemeName } from 'react-native';
import type { GameCard } from '@/db/types';
import { AppError } from '@/errors/codes';
import { beginSession } from '@/state/sessionStore';
import { BUILT_THEMES, resolveTheme } from '@/theme/resolveTheme';
import { getTheme } from '@/theme/themes';
import type { Services } from '../services';
import { startCard } from '../setup/saveAndStart';

export interface StartSessionOptions {
  readonly appVersion: string;
  /** The device appearance at the tap (`Appearance.getColorScheme()`; null when unknown = light). */
  readonly colorScheme: ColorSchemeName | null;
  /** Tests only; the app draws a random seed. */
  readonly seed?: number;
}

/** Returns the new game's id; navigate to `/play/[gameId]` next. */
export async function startSession(services: Services, card: GameCard, options: StartSessionOptions): Promise<number> {
  const profile = await services.repos.profiles.get(card.profileId);
  if (profile === null) throw new AppError('DB_INTEGRITY');

  const themeId = resolveTheme(profile.themePref, profile.lightTheme, options.colorScheme ?? 'light', BUILT_THEMES);
  const theme = getTheme(themeId);
  // Only the theme's own set is loaded, and only for a child whose sound is on (§6.10); a
  // different set from the last game replaces it. The adapter never throws.
  // A child with sound off releases whatever an earlier game loaded.
  if (profile.soundOn) void services.platform.sound.preload(theme.feedback.sound.set);
  else void services.platform.sound.unload();
  const started = await startCard(services.repos, card, options.appVersion, themeId, options.seed);

  beginSession(services.session, {
    config: card.config,
    start: {
      gameId: started.gameId,
      seed: started.seed,
      profileId: profile.id,
      sensory: { feedback: theme.feedback, soundOn: profile.soundOn, hapticsOn: profile.hapticsOn },
    },
    stats: started.stats,
    options: { wrongAnswerHoldMs: theme.motion.wrongAnswerHoldMs },
    themeId,
  });
  return started.gameId;
}
