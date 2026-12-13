// Saves a card (an identical setup reuses its card, A2) and starts an in_progress game row so the
// child can open /play/[gameId] without the gate. src/features/play/startSession.ts resolves the
// theme and begins the live session around `startCard`.
import * as Crypto from 'expo-crypto';
import type { GameCard, Repos } from '@/db/types';
import type { FactStatsSnapshot } from '@/engine/selector';
import { configKey, validateConfig } from '@/engine/config';
import { RULES_VERSION, type GameConfig } from '@/engine/game/types';
import { AppError } from '@/errors/codes';
import { loadFactStats } from '@/state/sessionStore';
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
  /**
   * The fact-stats snapshot (§4.8): Q9 and Q10 for the chosen operations on Gentle and Strong,
   * empty on Off. Loaded right after the game row is inserted, before the countdown, so it holds
   * exactly the attempts stored before this game's first attempt.
   */
  readonly stats: FactStatsSnapshot;
}

/** Fixed game seed in an E2E build (EXPO_PUBLIC_E2E=1, §14.3); never used otherwise. */
export const E2E_SEED = 20261212;

/** The seed for a new game: random (§3.2), or `E2E_SEED` when `e2e` (the `e2e` EAS profile only). */
export function defaultSeed(e2e: boolean = process.env.EXPO_PUBLIC_E2E === '1'): number {
  return e2e ? E2E_SEED : Crypto.getRandomValues(new Uint32Array(1))[0];
}

/**
 * Marks the card played and inserts the `in_progress` game row with a random 32-bit seed (§3.2)
 * and the theme resolved for this game (A35, recorded for playtest analysis), then loads the
 * fact-stats snapshot for the adaptive selector (§4.8).
 */
export async function startCard(
  repos: Repos,
  card: GameCard,
  appVersion: string,
  themeId: ThemeId,
  seed: number = defaultSeed(),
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
  const stats = await loadFactStats(repos.queries, card.profileId, card.config, started.startedAt);
  return { gameId: started.id, seed, startedAt: started.startedAt, stats };
}
