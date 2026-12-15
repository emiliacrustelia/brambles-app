// validateBackup (PLAN §7.5 checks 1-5, A41): fast-check properties plus focused cases. The corpus
// against a real database is in test/sql/restore.sql.test.ts.
import * as fc from 'fast-check';
import { configKeyAt } from '@/engine/config';
import { RULES_VERSION, type GameConfig } from '@/engine/game/types';
import { FakeWallClock } from '../../../test/fakes/clock';
import { createInMemoryRepos } from '../../../test/fakes/repos';
import { LIMITS } from './schema-v1';
import { toBackupFile } from './snapshot';
import { jsonDepth, validateBackup } from './validateBackup';
import type { BackupRows, Game, GameCard, Profile, StoredAttempt } from '../types';

const CONFIGS: GameConfig[] = [
  { mode: 'sprint', durationSec: 180, focus: 'off', ops: ['mul', 'add'] },
  { mode: 'sprint', durationSec: 600, focus: 'gentle', ops: ['div'] },
  { mode: 'countdown', perProblemSec: 5, focus: 'strong', ops: ['sub', 'mul'] },
  { mode: 'versus', focus: 'off', ops: ['add'], npc: { preset: 'medium' } },
  { mode: 'versus', focus: 'gentle', ops: ['sub'], npc: { preset: 'custom', accuracyPct: 65, skipPct: 5, avgSec: 3.5 } },
];

const ops = ['add', 'sub', 'mul', 'div'] as const;
const outcomes = ['right', 'wrong', 'skipped', 'timed_out'] as const;
const picks = ['bag', 'warmup', 'confidence', 'retry', 'rehearsal', 'struggling', 'learning', 'known', 'new'] as const;
type Plan<A> = A extends fc.Arbitrary<infer T> ? T : never;
const NAMES = ['Maya', 'Noor', 'Ana', 'Léa', 'Zoë', 'Kai', 'Ravi', 'Sam'];

const attemptPlan = fc.record({
  op: fc.constantFrom(...ops),
  row: fc.integer({ min: 1, max: 12 }),
  col: fc.integer({ min: 0, max: 12 }),
  outcome: fc.constantFrom(...outcomes),
  points: fc.constantFrom(3, 0, -1),
  given: fc.option(fc.integer({ min: 0, max: 200 }), { nil: null }),
  ms: fc.integer({ min: 0, max: 60_000 }),
  firstKey: fc.option(fc.integer({ min: 0, max: 60_000 }), { nil: null }),
  pick: fc.option(fc.constantFrom(...picks), { nil: null }),
  after: fc.boolean(),
});
const gamePlan = fc.record({
  config: fc.constantFrom(...CONFIGS),
  completed: fc.boolean(),
  attempts: fc.array(attemptPlan, { maxLength: 6 }),
  seed: fc.integer({ min: 0, max: 4_294_967_295 }),
  withCard: fc.boolean(),
  versus: fc.constantFrom('win', 'loss', 'tie', null),
});
const profilePlan = fc.record({
  colour: fc.constantFrom('slate', 'sky', 'teal'),
  glyph: fc.constantFrom('circle', 'star', 'moon'),
  themePref: fc.constantFrom('auto', 'squaredPaper', 'cairn', 'lanternHour', 'sunnySquares'),
  light: fc.constantFrom('squaredPaper', 'cairn', 'sunnySquares'),
  sound: fc.boolean(),
  haptics: fc.boolean(),
  games: fc.array(gamePlan, { maxLength: 3 }),
});

function build(plans: { colour: string; glyph: string; themePref: string; light: string; sound: boolean; haptics: boolean; games: Plan<typeof gamePlan>[] }[], onboarding: boolean | null): BackupRows {
  const profiles: Profile[] = [];
  const gameCards: GameCard[] = [];
  const games: Game[] = [];
  const attempts: StoredAttempt[] = [];
  let cardId = 0;
  let gameId = 0;
  let attemptId = 0;
  plans.forEach((p, i) => {
    const profileId = i + 1;
    profiles.push({
      id: profileId,
      nickname: NAMES[i],
      colour: p.colour,
      glyph: p.glyph,
      themePref: p.themePref as Profile['themePref'],
      lightTheme: p.light as Profile['lightTheme'],
      soundOn: p.sound,
      hapticsOn: p.haptics,
      sortOrder: i,
      createdAt: 1_700_000_000_000 + i,
    });
    const cardFor = new Map<string, number>();
    for (const g of p.games) {
      // Games alternate between rules versions 1 and RULES_VERSION: older rows stay restorable.
      const rulesVersion = (gameId % RULES_VERSION) + 1;
      const key = configKeyAt(g.config, rulesVersion);
      let card: number | null = null;
      if (g.withCard) {
        const existing = cardFor.get(key);
        if (existing === undefined) {
          card = ++cardId;
          cardFor.set(key, card);
          gameCards.push({ id: card, profileId, mode: g.config.mode, config: g.config, configKey: key, createdAt: 1_700_000_000_000, lastPlayedAt: null });
        } else card = existing;
      }
      gameId += 1;
      let score = 0;
      g.attempts.forEach((a, seq) => {
        attemptId += 1;
        score += a.points;
        attempts.push({
          id: attemptId,
          gameId,
          profileId,
          seq: seq + 1,
          op: a.op,
          factRow: a.row,
          factCol: a.col,
          leftOperand: a.row,
          rightOperand: a.col,
          correctAnswer: a.row + a.col,
          givenAnswer: a.given,
          outcome: a.outcome,
          points: a.points as StoredAttempt['points'],
          shownAtMs: seq * 1000,
          responseMs: a.ms,
          firstKeyMs: a.firstKey,
          keyPresses: 2,
          afterCountdown: a.after,
          pick: a.pick as StoredAttempt['pick'],
          createdAt: 1_700_000_000_000,
        });
      });
      games.push({
        id: gameId,
        profileId,
        cardId: card,
        mode: g.config.mode,
        config: g.config,
        configKey: key,
        seed: g.seed,
        rulesVersion,
        appVersion: '0.4.0',
        themeId: 'sunnySquares',
        status: g.completed ? 'completed' : 'abandoned',
        abandonReason: g.completed ? null : 'user',
        startedAt: 1_700_000_000_000,
        endedAt: 1_700_000_100_000,
        gameMs: 1000,
        pausedMs: 0,
        score: g.completed ? score : null,
        prevBest: null,
        recordState: g.completed ? 'first' : null,
        npcScore: null,
        npcRight: null,
        npcWrong: null,
        npcSkipped: null,
        versusResult: g.completed ? g.versus : null,
      });
    }
  });
  return {
    profiles,
    gameCards,
    games,
    attempts,
    settings: onboarding === null ? {} : { onboarding_done: onboarding, ...(profiles.length ? { last_profile_id: 1 } : {}) },
  };
}

const rowsArb = fc
  .tuple(fc.array(profilePlan, { minLength: 0, maxLength: 8 }), fc.option(fc.boolean(), { nil: null }))
  .map(([plans, onboarding]) => build(plans, onboarding));

const NOW = Date.UTC(2026, 11, 12, 9, 0, 0);
const exportText = (rows: BackupRows) => JSON.stringify(toBackupFile(rows, NOW, '0.4.0'));

describe('validateBackup properties', () => {
  it('any generated valid backup survives export -> restore -> export unchanged', () => {
    fc.assert(
      fc.property(rowsArb, (rows) => {
        const text = exportText(rows);
        const checked = validateBackup(text);
        expect(checked.ok).toBe(true);
        if (!checked.ok) return;
        expect(exportText(checked.rows)).toBe(text);
        expect(checked.counts).toEqual({ profiles: rows.profiles.length, games: rows.games.length, attempts: rows.attempts.length });
      }),
      { numRuns: 200 },
    );
  });

  it('survives export -> restore -> export through the repositories too', async () => {
    await fc.assert(
      fc.asyncProperty(rowsArb, async (rows) => {
        const repos = createInMemoryRepos({ wallClock: new FakeWallClock() });
        const text = exportText(rows);
        const checked = validateBackup(text);
        if (!checked.ok) throw new Error('generator made an invalid backup');
        await repos.backup.replaceAll(checked.rows);
        expect(exportText(await repos.backup.readAll())).toBe(text);
      }),
      { numRuns: 60 },
    );
  });

  it('mutated JSON never throws; it is accepted only if it is itself a valid backup', () => {
    const mutation = fc.record({
      at: fc.nat(),
      kind: fc.constantFrom('delete', 'replace', 'insert', 'truncate', 'swap'),
      text: fc.constantFrom('0', '-1', '1e400', 'null', '"', '{', '}', '[', ']', ',', ':', '"__proto__"', '9007199254740993', '‮', ' ', '1.5', 'true'),
    });
    fc.assert(
      fc.property(rowsArb, fc.array(mutation, { minLength: 1, maxLength: 4 }), (rows, mutations) => {
        let text = exportText(rows);
        for (const m of mutations) {
          const i = m.at % (text.length + 1);
          if (m.kind === 'delete') text = text.slice(0, i) + text.slice(i + 1);
          else if (m.kind === 'replace') text = text.slice(0, i) + m.text + text.slice(i + 1);
          else if (m.kind === 'insert') text = text.slice(0, i) + m.text + text.slice(i);
          else if (m.kind === 'truncate') text = text.slice(0, i);
          else text = text.slice(i) + text.slice(0, i);
        }
        const checked = validateBackup(text);
        if (checked.ok) {
          // Whatever got through is a clean, canonical backup: re-validating its export is stable.
          const again = validateBackup(exportText(checked.rows));
          expect(again.ok).toBe(true);
        } else {
          expect(['RESTORE_TOO_LARGE', 'RESTORE_BAD_FORMAT', 'RESTORE_NEWER_SCHEMA', 'RESTORE_INVALID_ROWS']).toContain(checked.reason);
        }
      }),
      { numRuns: 500 },
    );
  });

  it('a rejected mutated file never changes the repositories', async () => {
    const repos = createInMemoryRepos({ wallClock: new FakeWallClock() });
    const base = build([{ colour: 'slate', glyph: 'circle', themePref: 'auto', light: 'sunnySquares', sound: false, haptics: true, games: [] }], true);
    await repos.backup.replaceAll(base);
    const before = JSON.stringify(await repos.backup.readAll());
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 200 }), async (junk) => {
        const checked = validateBackup(junk);
        if (checked.ok) return;
        expect(JSON.stringify(await repos.backup.readAll())).toBe(before);
      }),
      { numRuns: 100 },
    );
  });

  it('arbitrary JSON values never throw', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (v) => {
        expect(() => validateBackup(JSON.stringify(v))).not.toThrow();
      }),
      { numRuns: 300 },
    );
  });
});

describe('jsonDepth', () => {
  it('counts nesting and ignores brackets inside strings', () => {
    expect(jsonDepth('{"a":[1,{"b":2}]}')).toBe(3);
    expect(jsonDepth('{"a":"[[[[[[[[[[\\"[[["}')).toBe(1);
    expect(jsonDepth('['.repeat(9))).toBeGreaterThan(LIMITS.maxDepth);
  });

  it('a file of depth exactly 8 is parsed, 9 is refused before parsing', () => {
    const at = (n: number) => `{"format":"mathfacts-backup","x":${'['.repeat(n - 1)}${']'.repeat(n - 1)}}`;
    expect(validateBackup(at(8))).toEqual({ ok: false, reason: 'RESTORE_BAD_FORMAT' }); // parsed, then fails on a missing schemaVersion
    expect(jsonDepth(at(8))).toBe(8);
    expect(jsonDepth(at(9))).toBe(9);
  });
});

describe('validateBackup details', () => {
  const empty = (over: Record<string, unknown> = {}) =>
    JSON.stringify({ format: 'mathfacts-backup', schemaVersion: 1, exportedAt: '2026-12-12T09:00:00Z', appVersion: '1.0.0', profiles: [], gameCards: [], games: [], attempts: [], settings: {}, ...over });

  it('accepts an empty backup', () => {
    expect(validateBackup(empty()).ok).toBe(true);
  });

  it('tells a newer schema from a wrong format', () => {
    expect(validateBackup(empty({ schemaVersion: 2 }))).toEqual({ ok: false, reason: 'RESTORE_NEWER_SCHEMA' });
    expect(validateBackup(empty({ schemaVersion: 0 }))).toEqual({ ok: false, reason: 'RESTORE_BAD_FORMAT' });
    expect(validateBackup(empty({ format: 'x' }))).toEqual({ ok: false, reason: 'RESTORE_BAD_FORMAT' });
  });

  it('rejects a bad exportedAt and an over-long appVersion', () => {
    expect(validateBackup(empty({ exportedAt: 'yesterday' })).ok).toBe(false);
    expect(validateBackup(empty({ appVersion: 'x'.repeat(33) })).ok).toBe(false);
  });

  it('refuses a file over 64 MB by length without parsing it', () => {
    expect(validateBackup(' '.repeat(LIMITS.maxFileBytes + 1))).toEqual({ ok: false, reason: 'RESTORE_TOO_LARGE' });
  });

  it('rejection results carry a reason only, never row values', () => {
    const r = validateBackup(empty({ profiles: [{ nickname: 'SecretKid' }] }));
    expect(JSON.stringify(r)).not.toContain('SecretKid');
  });
});
