// Shared contract suite for the C5 repositories (src/db/types.ts). Run against the in-memory
// fakes now (repos.fake.test.ts) and against the real expo-sqlite repositories by step 03b, so
// both behave the same. A harness supplies fresh, empty repositories and the wall clock they use.
import type { GameSummary, AttemptRecord, GameConfig } from '@/engine/game/types';
import type { Repos, StartGameInput } from '@/db/types';
import { AppError, isAppError } from '@/errors/codes';
import type { FakeWallClock } from '../fakes/clock';

export interface RepoHarness {
  readonly repos: Repos;
  readonly wallClock: FakeWallClock;
  close?(): void | Promise<void>;
}

const SPRINT: GameConfig = { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['add', 'sub', 'mul', 'div'] };
const SPRINT_KEY = 'r1|sprint|d=180|f=off|ops=add+sub+mul+div';
const COUNTDOWN: GameConfig = { mode: 'countdown', perProblemSec: 5, focus: 'off', ops: ['mul'] };
const COUNTDOWN_KEY = 'r1|countdown|t=5|n=20|f=off|ops=mul';

const summary = (score: number, extra: Partial<GameSummary> = {}): GameSummary => ({
  score,
  gameMs: 180_000,
  pausedMs: 0,
  npc: null,
  versusResult: null,
  ...extra,
});

export function attemptRecord(seq: number, over: Partial<AttemptRecord> = {}): AttemptRecord {
  return {
    seq,
    op: 'mul',
    factRow: 7,
    factCol: 8,
    leftOperand: 7,
    rightOperand: 8,
    correctAnswer: 56,
    givenAnswer: 56,
    outcome: 'right',
    points: 3,
    shownAtMs: seq * 2000,
    responseMs: 1500,
    firstKeyMs: 600,
    keyPresses: 3,
    afterCountdown: seq === 1,
    pick: 'bag',
    ...over,
  };
}

async function expectAppError(p: Promise<unknown>, code: AppError['code']) {
  const e = await p.then(
    () => null,
    (err: unknown) => err,
  );
  expect(isAppError(e)).toBe(true);
  expect((e as AppError).code).toBe(code);
  expect((e as AppError).message).toBe(code);
}

export function describeRepoContract(name: string, makeHarness: () => Promise<RepoHarness> | RepoHarness): void {
  describe(`repository contract C5: ${name}`, () => {
    let h: RepoHarness;
    let r: Repos;

    beforeEach(async () => {
      h = await makeHarness();
      r = h.repos;
    });
    afterEach(async () => {
      await h.close?.();
    });

    const newProfile = async (nickname = 'Maya') => {
      const res = await r.profiles.create({ nickname, colour: 'slate', glyph: 'circle' });
      if (!res.ok) throw new Error(`fixture profile refused: ${res.reason}`);
      return res.profile;
    };

    const newGame = async (profileId: number, over: Partial<StartGameInput> = {}) =>
      r.games.start({
        profileId,
        cardId: null,
        config: SPRINT,
        configKey: SPRINT_KEY,
        seed: 1234,
        rulesVersion: 1,
        appVersion: '0.1.0',
        themeId: 'sunnySquares',
        ...over,
      });

    // ----------------------------------------------------------------------------- profiles

    describe('profiles', () => {
      it('creates with the schema defaults and the wall-clock stamp (A35, S20, A18)', async () => {
        const p = await newProfile('  Maya ');
        expect(p).toEqual({
          id: p.id,
          nickname: 'Maya',
          colour: 'slate',
          glyph: 'circle',
          themePref: 'auto',
          lightTheme: 'sunnySquares',
          soundOn: false,
          hapticsOn: true,
          sortOrder: 0,
          createdAt: h.wallClock.now(),
        });
        expect(await r.profiles.get(p.id)).toEqual(p);
        expect(await r.profiles.get(9999)).toBeNull();
      });

      it('refuses invalid nicknames with the validator reason', async () => {
        const make = (nickname: string) => r.profiles.create({ nickname, colour: 'c', glyph: 'g' });
        expect(await make('   ')).toEqual({ ok: false, reason: 'empty' });
        expect(await make('a'.repeat(17))).toEqual({ ok: false, reason: 'too_long' });
        expect(await make(`Ma${String.fromCodePoint(0x202e)}ya`)).toEqual({ ok: false, reason: 'bad_chars' });
        expect(await r.profiles.list()).toEqual([]);
      });

      it('refuses a duplicate nickname ignoring ASCII case (A42)', async () => {
        await newProfile('Maya');
        expect(await r.profiles.create({ nickname: 'maya', colour: 'c', glyph: 'g' })).toEqual({ ok: false, reason: 'duplicate' });
        expect(await r.profiles.create({ nickname: ' MAYA ', colour: 'c', glyph: 'g' })).toEqual({ ok: false, reason: 'duplicate' });
      });

      it('allows a reused nickname after deletion', async () => {
        const p = await newProfile('Maya');
        await r.profiles.remove(p.id);
        expect((await r.profiles.create({ nickname: 'maya', colour: 'c', glyph: 'g' })).ok).toBe(true);
      });

      it('allows at most 8 profiles (A22)', async () => {
        for (let i = 1; i <= 8; i++) await newProfile(`Kid ${i}`);
        expect(await r.profiles.create({ nickname: 'Ninth', colour: 'c', glyph: 'g' })).toEqual({ ok: false, reason: 'limit' });
        expect(await r.profiles.list()).toHaveLength(8);
      });

      it('lists by sort_order, then id', async () => {
        const a = await newProfile('A');
        const b = await newProfile('B');
        const c = await newProfile('C');
        await r.profiles.update(a.id, { sortOrder: 2 });
        await r.profiles.update(c.id, { sortOrder: 1 });
        expect((await r.profiles.list()).map((p) => p.id)).toEqual([b.id, c.id, a.id]);
      });

      it('updates fields and re-validates a changed nickname', async () => {
        const a = await newProfile('Maya');
        await newProfile('Sam');
        const up = await r.profiles.update(a.id, { soundOn: true, hapticsOn: false, themePref: 'cairn', lightTheme: 'squaredPaper' });
        expect(up.ok && up.profile).toMatchObject({ soundOn: true, hapticsOn: false, themePref: 'cairn', lightTheme: 'squaredPaper' });
        expect(await r.profiles.update(a.id, { nickname: 'SAM' })).toEqual({ ok: false, reason: 'duplicate' });
        expect(await r.profiles.update(a.id, { nickname: '' })).toEqual({ ok: false, reason: 'empty' });
        const renamed = await r.profiles.update(a.id, { nickname: 'MAYA' });
        expect(renamed.ok && renamed.profile.nickname).toBe('MAYA');
        await expectAppError(r.profiles.update(9999, { soundOn: true }), 'DB_INTEGRITY');
      });

      it('removing a profile cascades to its cards, games and attempts only (§7.2)', async () => {
        const a = await newProfile('Maya');
        const b = await newProfile('Sam');
        const card = await r.cards.upsert({ profileId: a.id, config: SPRINT, configKey: SPRINT_KEY });
        const ga = await newGame(a.id, { cardId: card.id });
        await r.attempts.insert(ga.id, a.id, attemptRecord(1));
        const gb = await newGame(b.id);
        await r.attempts.insert(gb.id, b.id, attemptRecord(1));
        await r.profiles.remove(a.id);
        expect(await r.profiles.get(a.id)).toBeNull();
        expect(await r.cards.listForProfile(a.id)).toEqual([]);
        expect(await r.games.get(ga.id)).toBeNull();
        expect(await r.attempts.listForGame(ga.id)).toEqual([]);
        expect(await r.attempts.listForGame(gb.id)).toHaveLength(1);
      });
    });

    // ----------------------------------------------------------------------------- cards

    describe('cards', () => {
      it('upserts by (profile, config key): an identical setup reuses its card (§8.2)', async () => {
        const p = await newProfile();
        const c1 = await r.cards.upsert({ profileId: p.id, config: SPRINT, configKey: SPRINT_KEY });
        expect(c1).toMatchObject({ profileId: p.id, mode: 'sprint', config: SPRINT, configKey: SPRINT_KEY, lastPlayedAt: null });
        expect(c1.createdAt).toBe(h.wallClock.now());
        const again = await r.cards.upsert({ profileId: p.id, config: SPRINT, configKey: SPRINT_KEY });
        expect(again.id).toBe(c1.id);
        expect(await r.cards.listForProfile(p.id)).toHaveLength(1);
        expect(await r.cards.get(c1.id)).toEqual(c1);
        expect(await r.cards.get(9999)).toBeNull();
        await expectAppError(r.cards.upsert({ profileId: 9999, config: SPRINT, configKey: SPRINT_KEY }), 'DB_INTEGRITY');
      });

      it('lists recently played first, never-played last (newest first among them)', async () => {
        const p = await newProfile();
        const a = await r.cards.upsert({ profileId: p.id, config: SPRINT, configKey: SPRINT_KEY });
        h.wallClock.advance(1000);
        const b = await r.cards.upsert({ profileId: p.id, config: COUNTDOWN, configKey: COUNTDOWN_KEY });
        h.wallClock.advance(1000);
        const versus: GameConfig = { mode: 'versus', npc: { preset: 'easy' }, focus: 'off', ops: ['add'] };
        const c = await r.cards.upsert({ profileId: p.id, config: versus, configKey: 'r1|versus|d=300|npc=easy|f=off|ops=add' });
        expect((await r.cards.listForProfile(p.id)).map((x) => x.id)).toEqual([c.id, b.id, a.id]);
        h.wallClock.advance(1000);
        await r.cards.touch(a.id);
        const touched = await r.cards.get(a.id);
        expect(touched?.lastPlayedAt).toBe(h.wallClock.now());
        expect((await r.cards.listForProfile(p.id)).map((x) => x.id)).toEqual([a.id, c.id, b.id]);
        await expect(r.cards.touch(9999)).resolves.toBeUndefined();
      });
    });

    // ----------------------------------------------------------------------------- games

    describe('games', () => {
      it('starts an in_progress game with every field and stamps started_at', async () => {
        const p = await newProfile();
        const started = await newGame(p.id);
        expect(started.startedAt).toBe(h.wallClock.now());
        expect(await r.games.get(started.id)).toEqual({
          id: started.id,
          profileId: p.id,
          cardId: null,
          mode: 'sprint',
          config: SPRINT,
          configKey: SPRINT_KEY,
          seed: 1234,
          rulesVersion: 1,
          appVersion: '0.1.0',
          themeId: 'sunnySquares',
          status: 'in_progress',
          abandonReason: null,
          startedAt: started.startedAt,
          endedAt: null,
          gameMs: null,
          pausedMs: 0,
          score: null,
          prevBest: null,
          recordState: null,
          npcScore: null,
          npcRight: null,
          npcWrong: null,
          npcSkipped: null,
          versusResult: null,
        });
        expect(await r.games.get(9999)).toBeNull();
        await expectAppError(newGame(9999), 'DB_INTEGRITY');
        await expectAppError(newGame(p.id, { cardId: 9999 }), 'DB_INTEGRITY');
      });

      it('completes with record states first, new_record, matched, none (§2.6, A13)', async () => {
        const p = await newProfile();
        const play = async (score: number) => {
          const g = await newGame(p.id);
          return r.games.complete(g.id, summary(score));
        };
        expect(await play(30)).toEqual({ score: 30, prevBest: null, recordState: 'first' });
        expect(await play(41)).toEqual({ score: 41, prevBest: 30, recordState: 'new_record' });
        expect(await play(41)).toEqual({ score: 41, prevBest: 41, recordState: 'matched' });
        expect(await play(-2)).toEqual({ score: -2, prevBest: 41, recordState: 'none' });
      });

      it('compares records within the same profile and config key only (S17)', async () => {
        const p = await newProfile('Maya');
        const q = await newProfile('Sam');
        await r.games.complete((await newGame(p.id)).id, summary(50));
        const other = await newGame(p.id, { config: COUNTDOWN, configKey: COUNTDOWN_KEY });
        expect((await r.games.complete(other.id, summary(10))).recordState).toBe('first');
        expect((await r.games.complete((await newGame(q.id)).id, summary(5))).recordState).toBe('first');
      });

      it('ignores abandoned and in-progress games for the previous best (Q5)', async () => {
        const p = await newProfile();
        const abandoned = await newGame(p.id);
        await r.games.abandon(abandoned.id, 'user');
        await newGame(p.id); // left in progress
        const g = await newGame(p.id);
        expect(await r.games.complete(g.id, summary(12))).toEqual({ score: 12, prevBest: null, recordState: 'first' });
      });

      it('writes every completion field, including Versus NPC totals', async () => {
        const p = await newProfile();
        const g = await newGame(p.id, { config: { mode: 'versus', npc: { preset: 'medium' }, focus: 'off', ops: ['add'] }, configKey: 'v' });
        h.wallClock.advance(330_000);
        await r.games.complete(
          g.id,
          summary(47, { gameMs: 300_000, pausedMs: 4_000, npc: { score: 39, right: 14, wrong: 3, skipped: 0 }, versusResult: 'win' }),
        );
        expect(await r.games.get(g.id)).toMatchObject({
          status: 'completed',
          score: 47,
          prevBest: null,
          recordState: 'first',
          endedAt: h.wallClock.now(),
          gameMs: 300_000,
          pausedMs: 4_000,
          npcScore: 39,
          npcRight: 14,
          npcWrong: 3,
          npcSkipped: 0,
          versusResult: 'win',
          abandonReason: null,
        });
      });

      it('refuses to complete a game that is not in progress, leaving it unchanged', async () => {
        const p = await newProfile();
        const g = await newGame(p.id);
        await r.games.complete(g.id, summary(10));
        await expectAppError(r.games.complete(g.id, summary(99)), 'DB_INTEGRITY');
        expect((await r.games.get(g.id))?.score).toBe(10);
        const a = await newGame(p.id);
        await r.games.abandon(a.id, 'pause_cap');
        await expectAppError(r.games.complete(a.id, summary(5)), 'DB_INTEGRITY');
        expect((await r.games.get(a.id))?.status).toBe('abandoned');
        await expectAppError(r.games.complete(9999, summary(5)), 'DB_INTEGRITY');
      });

      it('abandons an in-progress game once; later calls change nothing (A7)', async () => {
        const p = await newProfile();
        const g = await newGame(p.id);
        await r.attempts.insert(g.id, p.id, attemptRecord(1));
        h.wallClock.advance(5000);
        await r.games.abandon(g.id, 'user');
        const end = h.wallClock.now();
        h.wallClock.advance(5000);
        await r.games.abandon(g.id, 'pause_cap');
        expect(await r.games.get(g.id)).toMatchObject({ status: 'abandoned', abandonReason: 'user', endedAt: end, score: null, recordState: null });
        expect(await r.attempts.listForGame(g.id)).toHaveLength(1); // still count for familiarity
        await expect(r.games.abandon(9999, 'user')).resolves.toBeUndefined();
      });

      it("sweeps every in_progress game to abandoned with reason 'killed' (§2.5, §6.11)", async () => {
        const p = await newProfile();
        const a = await newGame(p.id);
        const b = await newGame(p.id);
        const done = await newGame(p.id);
        await r.games.complete(done.id, summary(3));
        await r.attempts.insert(a.id, p.id, attemptRecord(1));
        expect(await r.games.sweepInProgress()).toBe(2);
        for (const id of [a.id, b.id]) {
          expect(await r.games.get(id)).toMatchObject({ status: 'abandoned', abandonReason: 'killed', endedAt: h.wallClock.now() });
        }
        expect((await r.games.get(done.id))?.status).toBe('completed');
        expect(await r.attempts.listForGame(a.id)).toHaveLength(1);
        expect(await r.games.sweepInProgress()).toBe(0);
      });
    });

    // ----------------------------------------------------------------------------- attempts and queue

    describe('attempts and the write queue', () => {
      it('stores every AttemptRecord field plus ids and created_at', async () => {
        const p = await newProfile();
        const g = await newGame(p.id);
        const rec = attemptRecord(1, { givenAnswer: null, outcome: 'skipped', points: 0, firstKeyMs: null, keyPresses: 0, pick: 'bag' });
        await r.attempts.insert(g.id, p.id, rec);
        const [stored] = await r.attempts.listForGame(g.id);
        expect(stored).toEqual({ ...rec, id: stored.id, gameId: g.id, profileId: p.id, createdAt: h.wallClock.now() });
      });

      it('keeps insertion order under concurrent inserts and lists by seq', async () => {
        const p = await newProfile();
        const g = await newGame(p.id);
        await Promise.all([3, 1, 2, 5, 4].map((s) => r.attempts.insert(g.id, p.id, attemptRecord(s))));
        const rows = await r.attempts.listForGame(g.id);
        expect(rows.map((a) => a.seq)).toEqual([1, 2, 3, 4, 5]);
        const bySeq = new Map(rows.map((a) => [a.seq, a.id]));
        // ids follow the enqueue order 3, 1, 2, 5, 4
        expect([3, 1, 2, 5, 4].map((s) => bySeq.get(s))).toEqual([...rows.map((a) => a.id)].sort((x, y) => x - y));
      });

      it('refuses a duplicate seq, an unknown game and a value a CHECK refuses, with typed codes', async () => {
        const p = await newProfile();
        const g = await newGame(p.id);
        await r.attempts.insert(g.id, p.id, attemptRecord(1));
        await expectAppError(r.attempts.insert(g.id, p.id, attemptRecord(1)), 'DB_INTEGRITY');
        await expectAppError(r.attempts.insert(9999, p.id, attemptRecord(2)), 'DB_INTEGRITY');
        await expectAppError(r.attempts.insert(g.id, p.id, attemptRecord(3, { op: 'div', factRow: 0 })), 'DB_INTEGRITY');
        // a failed insert does not block the queue
        await r.attempts.insert(g.id, p.id, attemptRecord(4));
        expect((await r.attempts.listForGame(g.id)).map((a) => a.seq)).toEqual([1, 4]);
      });

      it('runs jobs one at a time in order; drain waits; failures never block later jobs (§6.7)', async () => {
        const q = r.writeQueue;
        const log: string[] = [];
        let running = 0;
        const job = (name: string, fail = false) => async () => {
          running++;
          expect(running).toBe(1);
          await Promise.resolve();
          log.push(name);
          running--;
          if (fail) throw new AppError('DB_WRITE_FAILED');
          return name;
        };
        const a = q.enqueue(job('a'));
        const b = q.enqueue(job('b', true));
        const c = q.enqueue(job('c'));
        expect(q.pending).toBe(3);
        await q.drain();
        expect(q.pending).toBe(0);
        expect(log).toEqual(['a', 'b', 'c']);
        await expect(a).resolves.toBe('a');
        await expectAppError(b, 'DB_WRITE_FAILED');
        await expect(c).resolves.toBe('c');
      });
    });

    // ----------------------------------------------------------------------------- settings

    describe('settings (C10 keys)', () => {
      it('round-trips every key as JSON and returns null when unset', async () => {
        expect(await r.settings.get('onboarding_done')).toBeNull();
        await r.settings.set('onboarding_done', true);
        await r.settings.set('last_profile_id', 3);
        await r.settings.set('gate_failures', { misses: 2, lockouts: 1 });
        await r.settings.set('gate_locked_until', 1_796_000_000_000);
        await r.settings.set('restore_in_progress', true);
        expect(await r.settings.get('onboarding_done')).toBe(true);
        expect(await r.settings.get('last_profile_id')).toBe(3);
        expect(await r.settings.get('gate_failures')).toEqual({ misses: 2, lockouts: 1 });
        expect(await r.settings.get('gate_locked_until')).toBe(1_796_000_000_000);
        expect(await r.settings.get('restore_in_progress')).toBe(true);
        await r.settings.set('gate_failures', { misses: 0, lockouts: 0 });
        expect(await r.settings.get('gate_failures')).toEqual({ misses: 0, lockouts: 0 });
        await r.settings.remove('restore_in_progress');
        expect(await r.settings.get('restore_in_progress')).toBeNull();
      });
    });

    // ----------------------------------------------------------------------------- backup (C5 v2)

    describe('backup read (C5 v2, §7.5)', () => {
      it('reads an empty database as empty lists and no settings', async () => {
        expect(await r.backup.readAll()).toEqual({ profiles: [], gameCards: [], games: [], attempts: [], settings: {} });
      });

      it('reads every row by id, the same shapes as the repositories, and only whitelisted settings', async () => {
        const b = await newProfile('Ben');
        const a = await newProfile('Ada');
        await r.profiles.update(a.id, { sortOrder: -1 });
        const card = await r.cards.upsert({ profileId: b.id, config: COUNTDOWN, configKey: COUNTDOWN_KEY });
        const g1 = await newGame(b.id, { cardId: card.id, config: COUNTDOWN, configKey: COUNTDOWN_KEY });
        await r.attempts.insert(g1.id, b.id, attemptRecord(2, { outcome: 'wrong', givenAnswer: 1, points: -1 }));
        await r.attempts.insert(g1.id, b.id, attemptRecord(1));
        await r.games.complete(g1.id, summary(2));
        const g2 = await newGame(a.id);
        await r.attempts.insert(g2.id, a.id, attemptRecord(1));
        await r.settings.set('onboarding_done', true);
        await r.settings.set('last_profile_id', a.id);
        await r.settings.set('gate_failures', { misses: 2, lockouts: 1 });
        await r.settings.set('gate_locked_until', 1_796_000_000_000);
        await r.settings.set('restore_in_progress', true);

        const rows = await r.backup.readAll();
        // By id, not by sort_order: Ada sorts first in the profile list but has the higher id.
        expect(rows.profiles).toEqual([await r.profiles.get(b.id), await r.profiles.get(a.id)]);
        expect(rows.gameCards).toEqual([await r.cards.get(card.id)]);
        expect(rows.games).toEqual([await r.games.get(g1.id), await r.games.get(g2.id)]);
        // By id (insertion order), not by seq.
        expect(rows.attempts.map((x) => [x.gameId, x.seq])).toEqual([
          [g1.id, 2],
          [g1.id, 1],
          [g2.id, 1],
        ]);
        expect(rows.attempts).toEqual(
          expect.arrayContaining([...(await r.attempts.listForGame(g1.id)), ...(await r.attempts.listForGame(g2.id))]),
        );
        // Gate state and the restore marker never go into a backup (§7.5 check 5).
        expect(rows.settings).toEqual({ onboarding_done: true, last_profile_id: a.id });
      });

      it('runs after every write enqueued before it (§6.7)', async () => {
        const p = await newProfile();
        const g = await newGame(p.id);
        const writes = [1, 2, 3].map((seq) => r.attempts.insert(g.id, p.id, attemptRecord(seq)));
        const rows = await r.backup.readAll();
        await Promise.all(writes);
        expect(rows.attempts.map((x) => x.seq)).toEqual([1, 2, 3]);
      });
    });

    // ----------------------------------------------------------------------------- restore, reset, delete (C5 v3)

    describe('restore, reset, delete and checkpoint (C5 v3, §7.5, A39, A41, A44)', () => {
      /** Two children: Ben (a card, a completed Countdown game, 2 attempts) and Ada (a Sprint game, 1 attempt). */
      const seed = async () => {
        const b = await newProfile('Ben');
        const a = await newProfile('Ada');
        const card = await r.cards.upsert({ profileId: b.id, config: COUNTDOWN, configKey: COUNTDOWN_KEY });
        const g1 = await newGame(b.id, { cardId: card.id, config: COUNTDOWN, configKey: COUNTDOWN_KEY });
        await r.attempts.insert(g1.id, b.id, attemptRecord(1));
        await r.attempts.insert(g1.id, b.id, attemptRecord(2, { outcome: 'wrong', givenAnswer: 1, points: -1 }));
        await r.games.complete(g1.id, summary(2));
        const g2 = await newGame(a.id);
        await r.attempts.insert(g2.id, a.id, attemptRecord(1));
        await r.settings.set('onboarding_done', true);
        await r.settings.set('last_profile_id', b.id);
        return { b, a, card, g1, g2 };
      };

      it('counts every row, for the whole database or one profile', async () => {
        expect(await r.backup.counts()).toEqual({ profiles: 0, games: 0, attempts: 0 });
        const { b, a } = await seed();
        expect(await r.backup.counts()).toEqual({ profiles: 2, games: 2, attempts: 3 });
        expect(await r.backup.counts(b.id)).toEqual({ profiles: 1, games: 1, attempts: 2 });
        expect(await r.backup.counts(a.id)).toEqual({ profiles: 1, games: 1, attempts: 1 });
        expect(await r.backup.counts(9999)).toEqual({ profiles: 0, games: 0, attempts: 0 });
      });

      it('replaceAll restores readAll exactly, ids and stamps included, and keeps gate state and the marker', async () => {
        const { b } = await seed();
        const before = await r.backup.readAll();
        const history = await r.queries.history(b.id, 'countdown');
        await r.backup.deleteAll();
        await r.settings.set('gate_failures', { misses: 1, lockouts: 2 });
        await r.settings.set('restore_in_progress', true);
        await r.settings.set('last_profile_id', 777);
        await r.backup.replaceAll(before);
        expect(await r.backup.readAll()).toEqual(before);
        expect(await r.queries.history(b.id, 'countdown')).toEqual(history);
        expect(await r.settings.get('gate_failures')).toEqual({ misses: 1, lockouts: 2 });
        expect(await r.settings.get('restore_in_progress')).toBe(true);
      });

      it('replaceAll replaces existing data and drops whitelisted settings the rows lack', async () => {
        const { b } = await seed();
        const snapshot = await r.backup.readAll();
        const onlyBen = {
          profiles: snapshot.profiles.filter((p) => p.id === b.id),
          gameCards: snapshot.gameCards,
          games: snapshot.games.filter((g) => g.profileId === b.id),
          attempts: snapshot.attempts.filter((x) => x.profileId === b.id),
          settings: {},
        };
        await r.backup.replaceAll(onlyBen);
        expect(await r.backup.readAll()).toEqual(onlyBen);
        expect(await r.settings.get('onboarding_done')).toBeNull();
      });

      it('replaceAll rejects a missing parent or a duplicate nickname with DB_INTEGRITY and changes nothing', async () => {
        await seed();
        const before = await r.backup.readAll();
        await expectAppError(
          r.backup.replaceAll({ ...before, attempts: [...before.attempts, { ...before.attempts[0], id: 99, seq: 50, gameId: 4242 }] }),
          'DB_INTEGRITY',
        );
        expect(await r.backup.readAll()).toEqual(before);
        await expectAppError(
          r.backup.replaceAll({ ...before, profiles: [...before.profiles, { ...before.profiles[0], id: 50, nickname: 'BEN' }] }),
          'DB_INTEGRITY',
        );
        expect(await r.backup.readAll()).toEqual(before);
      });

      it('resetProfile deletes one child\'s games and attempts and keeps the profile and cards', async () => {
        const { b, a, card } = await seed();
        const cardBefore = await r.cards.get(card.id);
        await r.backup.resetProfile(b.id);
        expect(await r.backup.counts(b.id)).toEqual({ profiles: 1, games: 0, attempts: 0 });
        expect(await r.backup.counts(a.id)).toEqual({ profiles: 1, games: 1, attempts: 1 });
        expect(await r.cards.get(card.id)).toEqual(cardBefore);
        expect(await r.queries.history(b.id, 'countdown')).toEqual([]);
        await r.backup.resetProfile(9999);
        expect(await r.backup.counts()).toEqual({ profiles: 2, games: 1, attempts: 1 });
      });

      it('deleteAll empties every table, settings included', async () => {
        await seed();
        await r.settings.set('gate_locked_until', 1_796_000_000_000);
        await r.settings.set('restore_in_progress', true);
        await r.backup.deleteAll();
        expect(await r.backup.readAll()).toEqual({ profiles: [], gameCards: [], games: [], attempts: [], settings: {} });
        expect(await r.settings.get('gate_locked_until')).toBeNull();
        expect(await r.settings.get('restore_in_progress')).toBeNull();
        expect(await r.profiles.list()).toEqual([]);
      });

      it('checkpoint runs after earlier writes and resolves true when nothing holds the WAL', async () => {
        const p = await newProfile();
        const g = await newGame(p.id);
        const write = r.attempts.insert(g.id, p.id, attemptRecord(1));
        await expect(r.backup.checkpoint()).resolves.toBe(true);
        expect(await r.attempts.listForGame(g.id)).toHaveLength(1);
        await write;
      });
    });

    // ----------------------------------------------------------------------------- queries

    describe('queries (§7.3, §4.8)', () => {
      const sortBy = <T>(rows: T[], key: (r: T) => string) => [...rows].sort((a, b) => key(a).localeCompare(key(b)));

      it('Q1–Q4 summarise one game', async () => {
        const p = await newProfile();
        const g = await newGame(p.id, { config: COUNTDOWN, configKey: COUNTDOWN_KEY });
        const recs = [
          attemptRecord(1, { responseMs: 1200 }),
          attemptRecord(2, { outcome: 'wrong', givenAnswer: 54, points: -1, responseMs: 4100 }),
          attemptRecord(3, { outcome: 'skipped', givenAnswer: null, points: 0, responseMs: 2500 }),
          attemptRecord(4, { outcome: 'timed_out', givenAnswer: null, points: 0, responseMs: 5000 }),
          attemptRecord(5, { responseMs: 4100 }),
        ];
        for (const a of recs) await r.attempts.insert(g.id, p.id, a);

        expect(sortBy(await r.queries.resultsSummary(g.id), (x) => x.outcome)).toEqual([
          { outcome: 'right', n: 2, pts: 6 },
          { outcome: 'skipped', n: 1, pts: 0 },
          { outcome: 'timed_out', n: 1, pts: 0 },
          { outcome: 'wrong', n: 1, pts: -1 },
        ]);

        const hist = await r.queries.timeHistogram(g.id, 1000, 4);
        expect(sortBy(hist, (x) => `${String(x.bin + 10).padStart(3, "0")}|${x.outcome}`)).toEqual([
          { bin: -1, outcome: 'timed_out', n: 1 },
          { bin: 1, outcome: 'right', n: 1 },
          { bin: 2, outcome: 'skipped', n: 1 },
          { bin: 4, outcome: 'right', n: 1 },
          { bin: 4, outcome: 'wrong', n: 1 },
        ]);

        const slow = await r.queries.slowest(g.id);
        expect(slow.map((x) => x.seq)).toEqual([4, 2, 5, 3, 1]); // ties broken by seq
        expect(slow[1]).toEqual({
          seq: 2,
          op: 'mul',
          left_operand: 7,
          right_operand: 8,
          correct_answer: 56,
          given_answer: 54,
          outcome: 'wrong',
          response_ms: 4100,
        });

        expect((await r.queries.misses(g.id)).map((x) => [x.seq, x.outcome, x.given_answer])).toEqual([
          [2, 'wrong', 54],
          [3, 'skipped', null],
          [4, 'timed_out', null],
        ]);
      });

      it('Q3 returns at most 10 rows', async () => {
        const p = await newProfile();
        const g = await newGame(p.id);
        for (let s = 1; s <= 12; s++) await r.attempts.insert(g.id, p.id, attemptRecord(s, { responseMs: s * 100 }));
        expect((await r.queries.slowest(g.id)).map((x) => x.seq)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
      });

      it('Q5 and bestScore read completed games for one profile and config key', async () => {
        const p = await newProfile();
        expect(await r.queries.bestScore(p.id, SPRINT_KEY)).toBeNull();
        const g1 = await newGame(p.id);
        await r.games.complete(g1.id, summary(20));
        const g2 = await newGame(p.id);
        await r.games.complete(g2.id, summary(35));
        const g3 = await newGame(p.id);
        expect(await r.queries.bestScore(p.id, SPRINT_KEY)).toBe(35);
        expect(await r.queries.previousBest(p.id, SPRINT_KEY, g2.id)).toBe(20);
        expect(await r.queries.previousBest(p.id, SPRINT_KEY, g3.id)).toBe(35);
        expect(await r.queries.bestScore(p.id, COUNTDOWN_KEY)).toBeNull();
      });

      it('Q6 history: completed games of one mode, newest first, best so far per config key', async () => {
        const p = await newProfile();
        const scores: [string, number][] = [
          [SPRINT_KEY, 20],
          ['other', 50],
          [SPRINT_KEY, 15],
          [SPRINT_KEY, 30],
        ];
        const ids: number[] = [];
        for (const [key, score] of scores) {
          h.wallClock.advance(60_000);
          const g = await newGame(p.id, { configKey: key });
          ids.push(g.id);
          await r.attempts.insert(g.id, p.id, attemptRecord(1));
          await r.attempts.insert(g.id, p.id, attemptRecord(2, { outcome: 'timed_out', givenAnswer: null, points: 0 }));
          await r.games.complete(g.id, summary(score));
        }
        h.wallClock.advance(60_000);
        const empty = await newGame(p.id);
        await r.games.complete(empty.id, summary(0));
        const abandoned = await newGame(p.id);
        await r.games.abandon(abandoned.id, 'user');
        const countdown = await newGame(p.id, { config: COUNTDOWN, configKey: COUNTDOWN_KEY });
        await r.games.complete(countdown.id, summary(9));

        const rows = await r.queries.history(p.id, 'sprint');
        expect(rows.map((x) => x.id)).toEqual([empty.id, ids[3], ids[2], ids[1], ids[0]]);
        expect(rows.map((x) => x.best_so_far)).toEqual([30, 30, 20, 50, 20]);
        expect(rows[1]).toMatchObject({ config_key: SPRINT_KEY, score: 30, record_state: 'new_record', versus_result: null, n_right: 1, n_wrong: 0, n_skipped: 1 });
        expect(rows[0]).toMatchObject({ n_right: null, n_wrong: null, n_skipped: null });
        expect((await r.queries.history(p.id, 'countdown')).map((x) => x.id)).toEqual([countdown.id]);
      });

      it('Q6 returns at most 50 games', async () => {
        const p = await newProfile();
        for (let i = 0; i < 52; i++) {
          h.wallClock.advance(1000);
          await r.games.complete((await newGame(p.id)).id, summary(i));
        }
        const rows = await r.queries.history(p.id, 'sprint');
        expect(rows).toHaveLength(50);
        expect(rows[0].score).toBe(51);
      });

      it('Q7 lifetime totals count completed games only', async () => {
        const p = await newProfile();
        const done = await newGame(p.id);
        await r.attempts.insert(done.id, p.id, attemptRecord(1));
        await r.attempts.insert(done.id, p.id, attemptRecord(2, { outcome: 'wrong', givenAnswer: 1, points: -1 }));
        await r.games.complete(done.id, summary(2));
        const gone = await newGame(p.id);
        await r.attempts.insert(gone.id, p.id, attemptRecord(1));
        await r.games.abandon(gone.id, 'user');
        expect(sortBy(await r.queries.lifetimeTotals(p.id), (x) => x.outcome)).toEqual([
          { outcome: 'right', n: 1 },
          { outcome: 'wrong', n: 1 },
        ]);
      });

      it('Q8–Q10 use the last 10 attempts per cell from any game, abandoned included (A7, A14)', async () => {
        const p = await newProfile();
        const g1 = await newGame(p.id);
        let seq = 0;
        // 12 attempts on 7 × 8: the 2 oldest (slow wrongs) fall outside the last 10.
        await r.attempts.insert(g1.id, p.id, attemptRecord(++seq, { outcome: 'wrong', givenAnswer: 1, points: -1, responseMs: 9000 }));
        await r.attempts.insert(g1.id, p.id, attemptRecord(++seq, { outcome: 'wrong', givenAnswer: 1, points: -1, responseMs: 9000 }));
        for (const ms of [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000]) {
          await r.attempts.insert(g1.id, p.id, attemptRecord(++seq, { responseMs: ms }));
        }
        await r.games.abandon(g1.id, 'user');
        const g2 = await newGame(p.id);
        await r.attempts.insert(g2.id, p.id, attemptRecord(1, { outcome: 'skipped', givenAnswer: null, points: 0, responseMs: 500 }));
        await r.attempts.insert(g2.id, p.id, attemptRecord(2, { outcome: 'timed_out', givenAnswer: null, points: 0, responseMs: 5000 }));
        // One wrong on 3 + 4 (another op) and one on 2 × 3.
        await r.attempts.insert(g2.id, p.id, attemptRecord(3, { op: 'add', factRow: 3, factCol: 4, leftOperand: 3, rightOperand: 4, correctAnswer: 7 }));
        await r.attempts.insert(g2.id, p.id, attemptRecord(4, { factRow: 2, factCol: 3, leftOperand: 2, rightOperand: 3, correctAnswer: 6, outcome: 'wrong', givenAnswer: 5, points: -1 }));

        const grid = await r.queries.familiarity(p.id, 'mul');
        const cell = (row: number, col: number) => grid.find((x) => x.fact_row === row && x.fact_col === col);
        expect(cell(7, 8)).toEqual({ fact_row: 7, fact_col: 8, n: 10, n_right: 8, median_ms: 4500 });
        expect(cell(2, 3)).toEqual({ fact_row: 2, fact_col: 3, n: 1, n_right: 0, median_ms: null });
        expect(grid).toHaveLength(2);

        const facts = await r.queries.factRows(p.id, 'mul');
        const f78 = facts.filter((x) => x.fact_row === 7 && x.fact_col === 8);
        expect(f78).toHaveLength(10);
        expect(f78.some((x) => x.response_ms === 9000)).toBe(false);
        const newest = [...f78].sort((a, b) => b.id - a.id)[0];
        expect(newest).toEqual({
          fact_row: 7,
          fact_col: 8,
          id: newest.id,
          outcome: 'timed_out',
          response_ms: 5000,
          first_key_ms: 600,
          key_presses: 3,
          after_countdown: 0,
          created_at: h.wallClock.now(),
        });
        expect(facts.filter((x) => x.fact_row === 2)).toHaveLength(1);

        const pace = await r.queries.paceRows(p.id, 'mul');
        expect(pace).toHaveLength(8);
        expect(pace.every((x) => x.response_ms >= 1000)).toBe(true);
        expect(pace.map((x) => x.id)).toEqual([...pace.map((x) => x.id)].sort((a, b) => b - a));
        expect(pace[pace.length - 1]).toMatchObject({ response_ms: 1000, after_countdown: 0, key_presses: 3, first_key_ms: 600 });
        expect(await r.queries.paceRows(p.id, 'add')).toHaveLength(1);
        expect(await r.queries.familiarity(p.id, 'div')).toEqual([]);
      });

      it('Q10 returns the last 200 right answers', async () => {
        const p = await newProfile();
        const g = await newGame(p.id);
        for (let s = 1; s <= 205; s++) await r.attempts.insert(g.id, p.id, attemptRecord(s, { responseMs: s }));
        const pace = await r.queries.paceRows(p.id, 'mul');
        expect(pace).toHaveLength(200);
        expect(pace[0].response_ms).toBe(205);
        expect(pace[199].response_ms).toBe(6);
      });
    });
  });
}
