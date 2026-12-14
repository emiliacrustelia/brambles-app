// Shared fixture for the restore, undo and corpus SQL tests (PLAN §7.5, §14.3): a migrated
// better-sqlite3 database with two children, cards, completed and abandoned games, and settings.
import { createRepos } from '@/db/repos';
import type { Repos } from '@/db/types';
import { configKey } from '@/engine/config';
import { RULES_VERSION, type GameConfig, type GameSummary } from '@/engine/game/types';
import { attemptRecord } from '../contracts/repos.contract';
import { FakeWallClock } from '../fakes/clock';
import { betterSqliteDriver } from './driver';
import { openMigratedDb } from './migrate';

export const SPRINT: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul', 'add'] };
export const VERSUS: GameConfig = {
  mode: 'versus',
  focus: 'off',
  ops: ['sub'],
  npc: { preset: 'custom', accuracyPct: 60, skipPct: 10, avgSec: 3.5 },
};
export const NOW = Date.UTC(2026, 11, 12, 9, 30, 15);

export async function fixture(names: readonly string[] = ['Maya', 'Noor']) {
  const db = openMigratedDb();
  const wallClock = new FakeWallClock();
  wallClock.set(NOW);
  const repos: Repos = createRepos(betterSqliteDriver(db), wallClock);
  for (const nickname of names) {
    const p = await repos.profiles.create({ nickname, colour: 'slate', glyph: 'circle' });
    if (!p.ok) throw new Error('fixture');
  }
  const profiles = await repos.profiles.list();
  const card = await repos.cards.upsert({ profileId: profiles[0].id, config: SPRINT, configKey: configKey(SPRINT) });
  await repos.cards.touch(card.id);
  for (const [profile, config, cardId] of [
    [profiles[0], SPRINT, card.id],
    [profiles[0], SPRINT, card.id],
    [profiles[profiles.length - 1], VERSUS, null],
  ] as const) {
    const g = await repos.games.start({
      profileId: profile.id,
      cardId,
      config,
      configKey: configKey(config),
      seed: 4_000_000_000,
      rulesVersion: RULES_VERSION,
      appVersion: '0.4.0',
      themeId: 'sunnySquares',
    });
    await repos.attempts.insert(g.id, profile.id, attemptRecord(1));
    await repos.attempts.insert(g.id, profile.id, attemptRecord(2, { outcome: 'wrong', points: -1, givenAnswer: 5 }));
    await repos.attempts.insert(g.id, profile.id, attemptRecord(3, { op: 'add', outcome: 'skipped', points: 0, givenAnswer: null }));
    const summary: GameSummary = { score: 2, gameMs: 1000, pausedMs: 0, npc: null, versusResult: null };
    await repos.games.complete(g.id, summary);
  }
  await repos.settings.set('onboarding_done', true);
  await repos.settings.set('last_profile_id', profiles[0].id);
  await repos.settings.set('gate_failures', { misses: 2, lockouts: 1 });
  return { db, repos, wallClock, profiles };
}
