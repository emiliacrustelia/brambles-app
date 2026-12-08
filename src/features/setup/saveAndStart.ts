// Saves a card (an identical setup reuses its card, A2) and starts an in_progress game row so the
// child can open /play/[gameId] without the gate. src/features/play/startSession.ts resolves the
// theme and begins the live session around `startCard`.
import * as Crypto from 'expo-crypto';
import type { GameCard, Repos } from '@/db/types';
import { configKey, validateConfig } from '@/engine/config';
import { RULES_VERSION, type GameConfig } from '@/engine/game/types';
import { AppError } from '@/errors/codes';
import type { ThemeId } from '@/theme/themes';

/**
 * Validates the config with the engine's strict validator before anything is written (§2.6, A41).
 * The setup form only produces valid configs, so a failure is a programming error.
 */
export async function saveCard(repos: Repos, profileId: number, config: GameConfig): Promise<GameCard> {
  const checked = validateConfig(config);
  if (!checked.ok) throw new AppError('ASSERTION_FAILED');
  return repos.cards.upsert({ profileId, config: checked.config, configKey: configKey(checked.config) });
}

export interface StartedCard {
  readonly gameId: number;
  readonly seed: number;
  /** `game.started_at`, the fact-stats snapshot's `startedAt` (§4.8). */
  readonly startedAt: number;
}

/**
 * Marks the card played and inserts the `in_progress` game row with a random 32-bit seed (§3.2)
 * and the theme resolved for this game (A35, recorded for playtest analysis).
 */
export async function startCard(
  repos: Repos,
  card: GameCard,
  appVersion: string,
  themeId: ThemeId,
  seed: number = Crypto.getRandomValues(new Uint32Array(1))[0],
): Promise<StartedCard> {
  await repos.cards.touch(card.id);
  const started = await repos.games.start({
    profileId: card.profileId,
    cardId: card.id,
    config: card.config,
    configKey: card.configKey,
    seed,
    rulesVersion: RULES_VERSION,
    appVersion,
    themeId,
  });
  return { gameId: started.id, seed, startedAt: started.startedAt };
}
