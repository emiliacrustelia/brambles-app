// Test fakes (not contracts): in-memory implementations of every C5 repository and the write
// queue (src/db/types.ts). They mimic the SQLite schema's behaviour that callers can observe:
// ids are max(id) + 1 like an INTEGER PRIMARY KEY, nickname uniqueness folds ASCII case only
// (COLLATE NOCASE), deletes cascade as in §7.2, and the queries follow the §7.3 SQL exactly,
// including NULLs. test/contracts/repos.contract.ts holds them and the real repositories (03b)
// to the same behaviour.
import type {
  AppSettings,
  AttemptsRepo,
  BackupRepo,
  BackupRows,
  CardInput,
  DataCounts,
  CardsRepo,
  CompletedGame,
  Game,
  GameCard,
  GamesRepo,
  NewProfile,
  Profile,
  ProfilePatch,
  ProfileWriteResult,
  ProfilesRepo,
  Q1Row,
  Q2Row,
  Q3Row,
  Q4Row,
  Q6Row,
  Q7Row,
  Q8Row,
  Q9Row,
  Q10Row,
  QueriesRepo,
  RecordState,
  Repos,
  SettingKey,
  SettingsRepo,
  StartGameInput,
  StartedGame,
  StoredAttempt,
  WriteQueue,
  AbandonReason,
} from '@/db/types';
import type { AttemptRecord, GameSummary, Mode, Op, Outcome } from '@/engine/game/types';
import type { WallClock } from '@/engine/ports';
import { AppError } from '@/errors/codes';
import { validateNickname } from '@/features/profiles/nickname';

const MAX_PROFILES = 8;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const nextId = (rows: { id: number }[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
/** SQLite COLLATE NOCASE folds ASCII A–Z only. */
const nocase = (s: string) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/** Serialized async queue (§6.7): one job at a time, in order; a failure never blocks the next. */
export class InMemoryWriteQueue implements WriteQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private count = 0;

  get pending(): number {
    return this.count;
  }

  enqueue<T>(job: () => Promise<T>): Promise<T> {
    this.count++;
    const run = this.tail.then(job);
    const settle = () => {
      this.count--;
    };
    this.tail = run.then(settle, settle);
    return run;
  }

  async drain(): Promise<void> {
    while (this.count > 0) await this.tail;
  }
}

/** The in-memory tables, exposed for tests that need to inspect or seed them. */
export interface InMemoryTables {
  profiles: Profile[];
  cards: GameCard[];
  games: Game[];
  attempts: StoredAttempt[];
  settings: Map<string, string>;
  /** C5 v3: how many times `backup.checkpoint()` ran (the fake has no WAL). */
  checkpoints: number;
}

export interface InMemoryRepos extends Repos {
  readonly tables: InMemoryTables;
}

function checkAttempt(a: AttemptRecord): void {
  const ok =
    ['add', 'sub', 'mul', 'div'].includes(a.op) &&
    a.factRow >= 0 &&
    a.factRow <= 12 &&
    a.factCol >= 0 &&
    a.factCol <= 12 &&
    (a.op !== 'div' || a.factRow >= 1) &&
    ['right', 'wrong', 'skipped', 'timed_out'].includes(a.outcome) &&
    [3, 0, -1].includes(a.points) &&
    a.responseMs >= 0;
  if (!ok) throw new AppError('DB_INTEGRITY');
}

function lastTenPerCell(rows: StoredAttempt[]): StoredAttempt[] {
  const byCell = new Map<string, StoredAttempt[]>();
  for (const r of [...rows].sort((x, y) => y.id - x.id)) {
    const key = `${r.factRow}:${r.factCol}`;
    const list = byCell.get(key) ?? [];
    if (list.length < 10) list.push(r);
    byCell.set(key, list);
  }
  return [...byCell.values()].flat();
}

const byCellThenIdDesc = (x: StoredAttempt, y: StoredAttempt) =>
  x.factRow - y.factRow || x.factCol - y.factCol || y.id - x.id;

export function createInMemoryRepos(deps: { wallClock: WallClock }): InMemoryRepos {
  const { wallClock } = deps;
  const t: InMemoryTables = { profiles: [], cards: [], games: [], attempts: [], settings: new Map(), checkpoints: 0 };
  const writeQueue = new InMemoryWriteQueue();

  // ------------------------------------------------------------------------------- profiles

  function nicknameTaken(nickname: string, exceptId?: number): boolean {
    return t.profiles.some((p) => p.id !== exceptId && nocase(p.nickname) === nocase(nickname));
  }

  const profiles: ProfilesRepo = {
    async list() {
      return clone([...t.profiles].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id));
    },
    async get(id) {
      const p = t.profiles.find((x) => x.id === id);
      return p ? clone(p) : null;
    },
    async create(input: NewProfile): Promise<ProfileWriteResult> {
      const nick = validateNickname(input.nickname);
      if (!nick.ok) return { ok: false, reason: nick.reason };
      if (t.profiles.length >= MAX_PROFILES) return { ok: false, reason: 'limit' };
      if (nicknameTaken(nick.value)) return { ok: false, reason: 'duplicate' };
      const profile: Profile = {
        id: nextId(t.profiles),
        nickname: nick.value,
        colour: input.colour,
        glyph: input.glyph,
        themePref: 'auto',
        lightTheme: 'sunnySquares',
        soundOn: false,
        hapticsOn: true,
        sortOrder: 0,
        createdAt: wallClock.now(),
      };
      t.profiles.push(profile);
      return { ok: true, profile: clone(profile) };
    },
    async update(id: number, patch: ProfilePatch): Promise<ProfileWriteResult> {
      const i = t.profiles.findIndex((x) => x.id === id);
      if (i < 0) throw new AppError('DB_INTEGRITY');
      let next: Profile = { ...t.profiles[i], ...patch };
      if (patch.nickname !== undefined) {
        const nick = validateNickname(patch.nickname);
        if (!nick.ok) return { ok: false, reason: nick.reason };
        if (nicknameTaken(nick.value, id)) return { ok: false, reason: 'duplicate' };
        next = { ...next, nickname: nick.value };
      }
      t.profiles[i] = next;
      return { ok: true, profile: clone(next) };
    },
    async remove(id) {
      t.profiles = t.profiles.filter((p) => p.id !== id);
      t.cards = t.cards.filter((c) => c.profileId !== id);
      const gone = new Set(t.games.filter((g) => g.profileId === id).map((g) => g.id));
      t.games = t.games.filter((g) => g.profileId !== id);
      t.attempts = t.attempts.filter((a) => a.profileId !== id && !gone.has(a.gameId));
    },
  };

  // ------------------------------------------------------------------------------- cards

  const cards: CardsRepo = {
    async listForProfile(profileId) {
      const rows = t.cards.filter((c) => c.profileId === profileId);
      rows.sort(
        (a, b) =>
          (b.lastPlayedAt ?? -Infinity) - (a.lastPlayedAt ?? -Infinity) || b.createdAt - a.createdAt || b.id - a.id,
      );
      return clone(rows);
    },
    async get(id) {
      const c = t.cards.find((x) => x.id === id);
      return c ? clone(c) : null;
    },
    async upsert(input: CardInput) {
      if (!t.profiles.some((p) => p.id === input.profileId)) throw new AppError('DB_INTEGRITY');
      const existing = t.cards.find((c) => c.profileId === input.profileId && c.configKey === input.configKey);
      if (existing) return clone(existing);
      const card: GameCard = {
        id: nextId(t.cards),
        profileId: input.profileId,
        mode: input.config.mode,
        config: clone(input.config),
        configKey: input.configKey,
        createdAt: wallClock.now(),
        lastPlayedAt: null,
      };
      t.cards.push(card);
      return clone(card);
    },
    async touch(id) {
      const i = t.cards.findIndex((c) => c.id === id);
      if (i >= 0) t.cards[i] = { ...t.cards[i], lastPlayedAt: wallClock.now() };
    },
  };

  // ------------------------------------------------------------------------------- queries

  function bestOf(profileId: number, configKey: string, exceptGameId?: number): number | null {
    const scores = t.games
      .filter(
        (g) =>
          g.profileId === profileId &&
          g.configKey === configKey &&
          g.status === 'completed' &&
          g.id !== exceptGameId &&
          g.score !== null,
      )
      .map((g) => g.score as number);
    return scores.length ? Math.max(...scores) : null;
  }

  const attemptsOfGame = (gameId: number) => t.attempts.filter((a) => a.gameId === gameId);
  const problemRow = (a: StoredAttempt): Q4Row => ({
    seq: a.seq,
    op: a.op,
    left_operand: a.leftOperand,
    right_operand: a.rightOperand,
    correct_answer: a.correctAnswer,
    given_answer: a.givenAnswer,
    outcome: a.outcome,
  });

  const queries: QueriesRepo = {
    async resultsSummary(gameId): Promise<Q1Row[]> {
      const m = new Map<Outcome, Q1Row>();
      for (const a of attemptsOfGame(gameId)) {
        const r = m.get(a.outcome) ?? { outcome: a.outcome, n: 0, pts: 0 };
        m.set(a.outcome, { ...r, n: r.n + 1, pts: r.pts + a.points });
      }
      return [...m.values()].sort((x, y) => x.outcome.localeCompare(y.outcome));
    },
    async timeHistogram(gameId, binMs, lastBin): Promise<Q2Row[]> {
      const m = new Map<string, Q2Row>();
      for (const a of attemptsOfGame(gameId)) {
        const bin = a.outcome === 'timed_out' ? -1 : Math.min(Math.trunc(a.responseMs / binMs), lastBin);
        const key = `${bin}|${a.outcome}`;
        const r = m.get(key) ?? { bin, outcome: a.outcome, n: 0 };
        m.set(key, { ...r, n: r.n + 1 });
      }
      return [...m.values()].sort((x, y) => x.bin - y.bin || x.outcome.localeCompare(y.outcome));
    },
    async slowest(gameId): Promise<Q3Row[]> {
      return [...attemptsOfGame(gameId)]
        .sort((x, y) => y.responseMs - x.responseMs || x.seq - y.seq)
        .slice(0, 10)
        .map((a) => ({ ...problemRow(a), response_ms: a.responseMs }));
    },
    async misses(gameId): Promise<Q4Row[]> {
      return attemptsOfGame(gameId)
        .filter((a) => a.outcome !== 'right')
        .sort((x, y) => x.seq - y.seq)
        .map(problemRow);
    },
    async previousBest(profileId, configKey, gameId) {
      return bestOf(profileId, configKey, gameId);
    },
    async bestScore(profileId, configKey) {
      return bestOf(profileId, configKey);
    },
    async history(profileId, mode: Mode): Promise<Q6Row[]> {
      const games = t.games
        .filter((g) => g.profileId === profileId && g.mode === mode && g.status === 'completed')
        .sort((x, y) => x.startedAt - y.startedAt || x.id - y.id);
      const best = new Map<string, number>();
      const rows: Q6Row[] = games.map((g) => {
        const score = g.score as number;
        const b = Math.max(best.get(g.configKey) ?? -Infinity, score);
        best.set(g.configKey, b);
        const atts = attemptsOfGame(g.id);
        const count = (pred: (o: Outcome) => boolean) => (atts.length ? atts.filter((a) => pred(a.outcome)).length : null);
        return {
          id: g.id,
          started_at: g.startedAt,
          config_key: g.configKey,
          score,
          record_state: g.recordState as RecordState,
          versus_result: g.versusResult,
          n_right: count((o) => o === 'right'),
          n_wrong: count((o) => o === 'wrong'),
          n_skipped: count((o) => o === 'skipped' || o === 'timed_out'),
          best_so_far: b,
        };
      });
      return rows.sort((x, y) => y.started_at - x.started_at || y.id - x.id).slice(0, 50);
    },
    async lifetimeTotals(profileId): Promise<Q7Row[]> {
      const completed = new Set(t.games.filter((g) => g.status === 'completed').map((g) => g.id));
      const m = new Map<Outcome, number>();
      for (const a of t.attempts) {
        if (a.profileId === profileId && completed.has(a.gameId)) m.set(a.outcome, (m.get(a.outcome) ?? 0) + 1);
      }
      return [...m.entries()].map(([outcome, n]) => ({ outcome, n })).sort((x, y) => x.outcome.localeCompare(y.outcome));
    },
    async familiarity(profileId, op: Op): Promise<Q8Row[]> {
      const last10 = lastTenPerCell(t.attempts.filter((a) => a.profileId === profileId && a.op === op));
      const cells = new Map<string, StoredAttempt[]>();
      for (const a of last10) {
        const key = `${a.factRow}:${a.factCol}`;
        cells.set(key, [...(cells.get(key) ?? []), a]);
      }
      const rows: Q8Row[] = [...cells.values()].map((list) => {
        const rights = list
          .filter((a) => a.outcome === 'right')
          .map((a) => a.responseMs)
          .sort((x, y) => x - y);
        const m = rights.length;
        const median = m === 0 ? null : (rights[Math.floor((m + 1) / 2) - 1] + rights[Math.floor((m + 2) / 2) - 1]) / 2;
        return { fact_row: list[0].factRow, fact_col: list[0].factCol, n: list.length, n_right: m, median_ms: median };
      });
      return rows.sort((x, y) => x.fact_row - y.fact_row || x.fact_col - y.fact_col);
    },
    async factRows(profileId, op: Op): Promise<Q9Row[]> {
      return lastTenPerCell(t.attempts.filter((a) => a.profileId === profileId && a.op === op))
        .sort(byCellThenIdDesc)
        .map((a) => ({
          fact_row: a.factRow,
          fact_col: a.factCol,
          id: a.id,
          outcome: a.outcome,
          response_ms: a.responseMs,
          first_key_ms: a.firstKeyMs,
          key_presses: a.keyPresses,
          after_countdown: a.afterCountdown ? 1 : 0,
          created_at: a.createdAt,
        }));
    },
    async paceRows(profileId, op: Op): Promise<Q10Row[]> {
      return t.attempts
        .filter((a) => a.profileId === profileId && a.op === op && a.outcome === 'right')
        .sort((x, y) => y.id - x.id)
        .slice(0, 200)
        .map((a) => ({
          id: a.id,
          fact_row: a.factRow,
          fact_col: a.factCol,
          response_ms: a.responseMs,
          first_key_ms: a.firstKeyMs,
          key_presses: a.keyPresses,
          after_countdown: a.afterCountdown ? 1 : 0,
        }));
    },
  };

  // ------------------------------------------------------------------------------- games

  const games: GamesRepo = {
    async start(input: StartGameInput): Promise<StartedGame> {
      if (!t.profiles.some((p) => p.id === input.profileId)) throw new AppError('DB_INTEGRITY');
      if (input.cardId !== null && !t.cards.some((c) => c.id === input.cardId)) throw new AppError('DB_INTEGRITY');
      const startedAt = wallClock.now();
      const game: Game = {
        id: nextId(t.games),
        profileId: input.profileId,
        cardId: input.cardId,
        mode: input.config.mode,
        config: clone(input.config),
        configKey: input.configKey,
        seed: input.seed,
        rulesVersion: input.rulesVersion,
        appVersion: input.appVersion,
        themeId: input.themeId,
        status: 'in_progress',
        abandonReason: null,
        startedAt,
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
      };
      t.games.push(game);
      return { id: game.id, startedAt };
    },
    async get(id) {
      const g = t.games.find((x) => x.id === id);
      return g ? clone(g) : null;
    },
    async complete(gameId: number, summary: GameSummary): Promise<CompletedGame> {
      const i = t.games.findIndex((g) => g.id === gameId);
      if (i < 0 || t.games[i].status !== 'in_progress') throw new AppError('DB_INTEGRITY');
      const g = t.games[i];
      const prevBest = bestOf(g.profileId, g.configKey, g.id);
      const recordState: RecordState =
        prevBest === null ? 'first' : summary.score > prevBest ? 'new_record' : summary.score === prevBest ? 'matched' : 'none';
      t.games[i] = {
        ...g,
        status: 'completed',
        score: summary.score,
        prevBest,
        recordState,
        endedAt: wallClock.now(),
        gameMs: summary.gameMs,
        pausedMs: summary.pausedMs,
        npcScore: summary.npc?.score ?? null,
        npcRight: summary.npc?.right ?? null,
        npcWrong: summary.npc?.wrong ?? null,
        npcSkipped: summary.npc?.skipped ?? null,
        versusResult: summary.versusResult,
      };
      return { score: summary.score, prevBest, recordState };
    },
    async abandon(gameId: number, reason: AbandonReason) {
      const i = t.games.findIndex((g) => g.id === gameId);
      if (i < 0 || t.games[i].status !== 'in_progress') return;
      t.games[i] = { ...t.games[i], status: 'abandoned', abandonReason: reason, endedAt: wallClock.now() };
    },
    async sweepInProgress() {
      let n = 0;
      const now = wallClock.now();
      t.games = t.games.map((g) => {
        if (g.status !== 'in_progress') return g;
        n++;
        return { ...g, status: 'abandoned', abandonReason: 'killed', endedAt: now };
      });
      return n;
    },
  };

  // ------------------------------------------------------------------------------- attempts

  const attempts: AttemptsRepo = {
    insert(gameId: number, profileId: number, attempt: AttemptRecord) {
      return writeQueue.enqueue(async () => {
        checkAttempt(attempt);
        if (!t.games.some((g) => g.id === gameId) || !t.profiles.some((p) => p.id === profileId)) {
          throw new AppError('DB_INTEGRITY');
        }
        if (t.attempts.some((a) => a.gameId === gameId && a.seq === attempt.seq)) throw new AppError('DB_INTEGRITY');
        t.attempts.push({ ...clone(attempt), id: nextId(t.attempts), gameId, profileId, createdAt: wallClock.now() });
      });
    },
    async listForGame(gameId) {
      return clone(attemptsOfGame(gameId).sort((x, y) => x.seq - y.seq));
    },
  };

  // ------------------------------------------------------------------------------- settings

  const settings: SettingsRepo = {
    async get<K extends SettingKey>(key: K) {
      const raw = t.settings.get(key);
      return raw === undefined ? null : (JSON.parse(raw) as AppSettings[K]);
    },
    async set<K extends SettingKey>(key: K, value: AppSettings[K]) {
      t.settings.set(key, JSON.stringify(value));
    },
    async remove(key) {
      t.settings.delete(key);
    },
  };

  // ------------------------------------------------------------------------------- backup (C5 v2, v3)

  const BACKUP_KEYS: readonly SettingKey[] = ['onboarding_done', 'last_profile_id'];

  /** The schema rules replaceAll can break (§7.2): unique ids, NOCASE nicknames, cards per config, parents. */
  function checkRestorable(rows: BackupRows): void {
    const unique = (ids: number[]) => new Set(ids).size === ids.length;
    const profileIds = new Set(rows.profiles.map((p) => p.id));
    const cardIds = new Set(rows.gameCards.map((c) => c.id));
    const gameIds = new Set(rows.games.map((g) => g.id));
    const ok =
      unique(rows.profiles.map((p) => p.id)) &&
      unique(rows.gameCards.map((c) => c.id)) &&
      unique(rows.games.map((g) => g.id)) &&
      unique(rows.attempts.map((a) => a.id)) &&
      new Set(rows.profiles.map((p) => nocase(p.nickname))).size === rows.profiles.length &&
      new Set(rows.gameCards.map((c) => `${c.profileId}|${c.configKey}`)).size === rows.gameCards.length &&
      new Set(rows.attempts.map((a) => `${a.gameId}|${a.seq}`)).size === rows.attempts.length &&
      rows.gameCards.every((c) => profileIds.has(c.profileId)) &&
      rows.games.every((g) => profileIds.has(g.profileId) && (g.cardId === null || cardIds.has(g.cardId))) &&
      rows.attempts.every((a) => gameIds.has(a.gameId) && profileIds.has(a.profileId));
    if (!ok) throw new AppError('DB_INTEGRITY');
    for (const a of rows.attempts) checkAttempt(a);
  }

  const backup: BackupRepo = {
    readAll() {
      return writeQueue.enqueue(async (): Promise<BackupRows> => {
        const byId = <T extends { id: number }>(rows: T[]) => clone([...rows].sort((x, y) => x.id - y.id));
        const read = (key: SettingKey): unknown => {
          const raw = t.settings.get(key);
          if (raw === undefined) return undefined;
          try {
            return JSON.parse(raw) as unknown;
          } catch {
            return undefined;
          }
        };
        const onboarding = read('onboarding_done');
        const lastProfile = read('last_profile_id');
        return {
          profiles: byId(t.profiles),
          gameCards: byId(t.cards),
          games: byId(t.games),
          attempts: byId(t.attempts),
          settings: {
            ...(typeof onboarding === 'boolean' ? { onboarding_done: onboarding } : {}),
            ...(typeof lastProfile === 'number' ? { last_profile_id: lastProfile } : {}),
          },
        };
      });
    },
    counts(profileId?: number) {
      return writeQueue.enqueue(async (): Promise<DataCounts> => {
        const mine = (id: number) => profileId === undefined || id === profileId;
        return {
          profiles: t.profiles.filter((p) => mine(p.id)).length,
          games: t.games.filter((g) => mine(g.profileId)).length,
          attempts: t.attempts.filter((a) => mine(a.profileId)).length,
        };
      });
    },
    replaceAll(rows: BackupRows) {
      return writeQueue.enqueue(async () => {
        // Checked before anything changes, so a refusal leaves the tables as they were (rollback).
        checkRestorable(rows);
        t.profiles = clone([...rows.profiles]);
        t.cards = clone([...rows.gameCards]);
        t.games = clone([...rows.games]);
        t.attempts = clone([...rows.attempts]);
        for (const key of BACKUP_KEYS) t.settings.delete(key);
        if (rows.settings.onboarding_done !== undefined) {
          t.settings.set('onboarding_done', JSON.stringify(rows.settings.onboarding_done));
        }
        if (rows.settings.last_profile_id !== undefined) {
          t.settings.set('last_profile_id', JSON.stringify(rows.settings.last_profile_id));
        }
      });
    },
    resetProfile(profileId: number) {
      return writeQueue.enqueue(async () => {
        t.attempts = t.attempts.filter((a) => a.profileId !== profileId);
        t.games = t.games.filter((g) => g.profileId !== profileId);
      });
    },
    deleteAll() {
      return writeQueue.enqueue(async () => {
        t.profiles = [];
        t.cards = [];
        t.games = [];
        t.attempts = [];
        t.settings.clear();
      });
    },
    checkpoint() {
      return writeQueue.enqueue(async () => {
        t.checkpoints++;
        return true;
      });
    },
  };

  return { profiles, cards, games, attempts, settings, queries, backup, writeQueue, tables: t };
}
