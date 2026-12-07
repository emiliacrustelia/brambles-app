// Saves a card (an identical setup reuses its card, A2) and starts an in_progress game row so the
// child can open /play/[gameId] without the gate. Step 04 owns the full session start.
import * as Crypto from 'expo-crypto';
import type { GameCard, Repos } from '@/db/types';
import { configKey } from '@/features/_placeholders/config';
import { RULES_VERSION, type GameConfig } from '@/engine/game/types';
import { defaultThemeId } from '@/theme/themes';

export async function saveCard(repos: Repos, profileId: number, config: GameConfig): Promise<GameCard> {
  return repos.cards.upsert({ profileId, config, configKey: configKey(config) });
}

export async function startCard(
  repos: Repos,
  card: GameCard,
  appVersion: string,
  seed: number = Crypto.getRandomValues(new Uint32Array(1))[0],
): Promise<number> {
  await repos.cards.touch(card.id);
  const started = await repos.games.start({
    profileId: card.profileId,
    cardId: card.id,
    config: card.config,
    configKey: card.configKey,
    seed,
    rulesVersion: RULES_VERSION,
    appVersion,
    themeId: defaultThemeId,
  });
  return started.id;
}
