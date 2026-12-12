// Test harness for the play loop (PLAN §6.5, §14): app services over better-sqlite3 with the app's
// migration SQL and the recording platform fakes, a saved card, and helpers that move the fake
// monotonic clock and Jest's fake timers together (the wake-up timer is a real setTimeout).
import type Database from 'better-sqlite3';
import { createRepos } from '@/db/repos';
import type { GameCard, Profile } from '@/db/types';
import type { Digit, GameConfig, GameState } from '@/engine/game/types';
import { configKey } from '@/engine/config';
import { createServices, type Services } from '@/features/services';
import { startSession } from '@/features/play/startSession';
import { createFakePlatform, type FakePlatform } from '../fakes/platform';
import { betterSqliteDriver } from '../sql/driver';
import { openMigratedDb } from '../sql/migrate';

export const SPRINT: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add', 'mul'] };

export interface PlayHarness {
  readonly db: Database.Database;
  readonly services: Services;
  readonly platform: FakePlatform;
  readonly profile: Profile;
  readonly card: GameCard;
  /** Starts a game from the card (the real startSession) and returns its id. */
  start(seed?: number): Promise<number>;
  /** Moves the monotonic and wall clocks and fires every timer due by then. */
  advance(ms: number): void;
  state(): GameState;
  /** Types the correct answer (or `wrong` = correct + 1) and submits it. */
  answer(correct?: boolean): void;
  skip(): void;
  close(): void;
}

export async function createPlayHarness(
  opts: { config?: GameConfig; hapticsOn?: boolean; soundOn?: boolean } = {},
): Promise<PlayHarness> {
  const db = openMigratedDb();
  const platform = createFakePlatform();
  platform.wallClock.set(1_800_000_000_000);
  const repos = createRepos(betterSqliteDriver(db), platform.wallClock);
  const services = createServices(repos, platform.wallClock, platform);

  const created = await repos.profiles.create({ nickname: 'Robin', colour: 'slate', glyph: 'circle' });
  if (!created.ok) throw new Error('profile fixture');
  let profile = created.profile;
  if (opts.hapticsOn === false) {
    const updated = await repos.profiles.update(profile.id, { hapticsOn: false });
    if (!updated.ok) throw new Error('profile fixture');
    profile = updated.profile;
  }
  if (opts.soundOn === true) {
    const updated = await repos.profiles.update(profile.id, { soundOn: true });
    if (!updated.ok) throw new Error('profile fixture');
    profile = updated.profile;
  }
  const config = opts.config ?? SPRINT;
  const card = await repos.cards.upsert({ profileId: profile.id, config, configKey: configKey(config) });

  const h: PlayHarness = {
    db,
    services,
    platform,
    profile,
    card,
    start: (seed = 42) => startSession(services, card, { appVersion: '0.1.0', colorScheme: 'light', seed }),
    advance(ms) {
      platform.clock.advance(ms);
      platform.wallClock.advance(ms);
      jest.advanceTimersByTime(ms);
    },
    state() {
      const s = services.session.getState().state;
      if (s === null) throw new Error('no session');
      return s;
    },
    answer(correct = true) {
      const p = h.state().problem;
      if (p === null) throw new Error('no problem on screen');
      const value = correct ? p.fact.answer : p.fact.answer + 1;
      const { send: dispatch } = services.session.getState();
      for (const ch of String(value)) dispatch({ type: 'DIGIT', digit: Number(ch) as Digit, now: platform.clock.now() });
      dispatch({ type: 'SUBMIT', now: platform.clock.now() });
    },
    skip() {
      services.session.getState().send({ type: 'SKIP', now: platform.clock.now() });
    },
    close() {
      services.session.getState().end();
      db.close();
    },
  };
  return h;
}
