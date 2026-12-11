// CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent.
//
// C5: repository, write-queue and query APIs (PLAN §6.7, §7.3, §4.8, §2.6), and C10: the
// `app_setting` keys with their JSON value shapes (§7.1, A39, A41). Type-only. Implemented by
// step 03b over expo-sqlite + Drizzle; the in-memory fakes in test/fakes/ implement the same
// interfaces, and test/contracts/repos.contract.ts holds both to the same behaviour.
//
// Errors: repositories reject with `AppError` codes only (src/errors/codes.ts), never with row
// values, nicknames or SQL text (§6.13). Expected outcomes (duplicate nickname, profile limit)
// are result values, not errors.
import type {
  AttemptRecord,
  GameConfig,
  GameSummary,
  Mode,
  Op,
  Outcome,
  PickReason,
  Points,
  VersusResult,
} from '@/engine/game/types';
import type { FactAttemptRow, PaceRow } from '@/engine/selector';
import type { NicknameError } from '@/features/profiles/nickname';
import type { ThemeId } from '@/theme/themes';
import type { LightThemeId, ThemePref } from '@/theme/types';
import type { ABANDON_REASON_VALUES, GAME_STATUS_VALUES, RECORD_STATE_VALUES } from './schema';

// ------------------------------------------------------------------------------- enums

/** §7.1 game.status. */
export type GameStatus = (typeof GAME_STATUS_VALUES)[number];
/** §7.1 game.abandon_reason (A7): `killed` comes only from the startup sweep (§2.5). */
export type AbandonReason = (typeof ABANDON_REASON_VALUES)[number];
/** §2.6 step 2, A13. */
export type RecordState = (typeof RECORD_STATE_VALUES)[number];

/** A22: at most 8 profiles. */
export type MaxProfiles = 8;

// ------------------------------------------------------------------------------- domain rows

/** §7.1 profile, camelCase, booleans converted from 0/1. */
export interface Profile {
  readonly id: number;
  readonly nickname: string;
  /** Palette key, e.g. 'slate'. */
  readonly colour: string;
  /** Shape key, e.g. 'circle'. */
  readonly glyph: string;
  /** Default 'auto' (A35). */
  readonly themePref: ThemePref;
  /** Default 'sunnySquares' (A35). */
  readonly lightTheme: LightThemeId;
  /** Default false (S20). */
  readonly soundOn: boolean;
  /** Default true (A18). */
  readonly hapticsOn: boolean;
  readonly sortOrder: number;
  readonly createdAt: number;
}

/** Input for a new profile; the repository stamps `createdAt` and applies the schema defaults. */
export interface NewProfile {
  /** Raw input: the repository runs `validateNickname` (C10) and stores its `value`. */
  readonly nickname: string;
  readonly colour: string;
  readonly glyph: string;
}

export type ProfilePatch = Partial<{
  nickname: string;
  colour: string;
  glyph: string;
  themePref: ThemePref;
  lightTheme: LightThemeId;
  soundOn: boolean;
  hapticsOn: boolean;
  sortOrder: number;
}>;

/** Why a profile write was refused (§8.2 validation errors, A22, A42). */
export type ProfileWriteError = NicknameError | 'duplicate' | 'limit';

export type ProfileWriteResult =
  | { readonly ok: true; readonly profile: Profile }
  | { readonly ok: false; readonly reason: ProfileWriteError };

/** §7.1 game_card (A2), with `config_json` parsed. */
export interface GameCard {
  readonly id: number;
  readonly profileId: number;
  readonly mode: Mode;
  readonly config: GameConfig;
  readonly configKey: string;
  readonly createdAt: number;
  readonly lastPlayedAt: number | null;
}

/** Input for a card upsert. `configKey` is computed by the caller with the engine's configKey. */
export interface CardInput {
  readonly profileId: number;
  readonly config: GameConfig;
  readonly configKey: string;
}

/** §7.1 game, with `config_json` parsed. */
export interface Game {
  readonly id: number;
  readonly profileId: number;
  readonly cardId: number | null;
  readonly mode: Mode;
  readonly config: GameConfig;
  readonly configKey: string;
  readonly seed: number;
  readonly rulesVersion: number;
  readonly appVersion: string;
  readonly themeId: ThemeId;
  readonly status: GameStatus;
  readonly abandonReason: AbandonReason | null;
  readonly startedAt: number;
  readonly endedAt: number | null;
  readonly gameMs: number | null;
  readonly pausedMs: number;
  readonly score: number | null;
  readonly prevBest: number | null;
  readonly recordState: RecordState | null;
  readonly npcScore: number | null;
  readonly npcRight: number | null;
  readonly npcWrong: number | null;
  readonly npcSkipped: number | null;
  readonly versusResult: VersusResult | null;
}

/** Input for `GamesRepo.start` (§6.7 "Game start inserts an in_progress row"). */
export interface StartGameInput {
  readonly profileId: number;
  readonly cardId: number | null;
  readonly config: GameConfig;
  readonly configKey: string;
  /** Random 32-bit integer from expo-crypto (§3.2). */
  readonly seed: number;
  readonly rulesVersion: number;
  readonly appVersion: string;
  /** The resolved theme (§9.4), for playtest analysis only. */
  readonly themeId: ThemeId;
}

/** `GamesRepo.start` result: the row id and its `started_at` (the snapshot's `startedAt`, §4.8). */
export interface StartedGame {
  readonly id: number;
  readonly startedAt: number;
}

/** `GamesRepo.complete` result (§2.6, A13). */
export interface CompletedGame {
  readonly score: number;
  readonly prevBest: number | null;
  readonly recordState: RecordState;
}

/** A stored attempt: the engine record plus the columns the repository adds. */
export interface StoredAttempt extends AttemptRecord {
  readonly id: number;
  readonly gameId: number;
  readonly profileId: number;
  readonly createdAt: number;
}

// ------------------------------------------------------------------------------- repositories

/** Profiles (§7.1, A22, A42). */
export interface ProfilesRepo {
  /** Ordered by sort_order, then id. */
  list(): Promise<Profile[]>;
  get(id: number): Promise<Profile | null>;
  /**
   * Checks in this order: the nickname (C10), the limit of 8 ('limit'), then the NOCASE unique
   * index ('duplicate'; SQLite folds ASCII case only). Stores the validator's normalised value.
   */
  create(input: NewProfile): Promise<ProfileWriteResult>;
  /** Same nickname checks as create when the nickname changes. `DB_INTEGRITY` if no such id. */
  update(id: number, patch: ProfilePatch): Promise<ProfileWriteResult>;
  /** Cascades to cards, games and attempts (§7.2). */
  remove(id: number): Promise<void>;
}

/** Game cards (A2, §8.2 Game setup and Child home). */
export interface CardsRepo {
  /** Recent first: last_played_at DESC (never played last), then created_at DESC, id DESC. */
  listForProfile(profileId: number): Promise<GameCard[]>;
  get(id: number): Promise<GameCard | null>;
  /**
   * A setup identical to an existing card (same profile and config key) reuses that card (§8.2).
   * Rejects with `DB_INTEGRITY` for an unknown profile.
   */
  upsert(input: CardInput): Promise<GameCard>;
  /** Sets last_played_at to the wall clock; an unknown id is a no-op. */
  touch(id: number): Promise<void>;
}

/** Games (§2.5, §2.6, §6.7, §6.11). */
export interface GamesRepo {
  /** Inserts an `in_progress` row; stamps `started_at`. `DB_INTEGRITY` for an unknown profile or card. */
  start(input: StartGameInput): Promise<StartedGame>;
  get(id: number): Promise<Game | null>;
  /**
   * One transaction (§2.6): Q5 prev best → record_state (first / new_record / matched / none) →
   * status 'completed', score, ended_at, game_ms, paused_ms, NPC totals and versus result.
   * Rejects with `DB_INTEGRITY` if the game is not `in_progress`, `DB_TX_ROLLBACK` on rollback;
   * the game then stays `in_progress`.
   */
  complete(gameId: number, summary: GameSummary): Promise<CompletedGame>;
  /** in_progress → abandoned with the reason and ended_at. A game not in progress is left alone. */
  abandon(gameId: number, reason: AbandonReason): Promise<void>;
  /** Startup sweep (§6.11): every in_progress game → abandoned, reason 'killed'. Returns the count. */
  sweepInProgress(): Promise<number>;
}

/** Attempts (§6.7 "Writes"). */
export interface AttemptsRepo {
  /**
   * Enqueued on the WriteQueue the moment the attempt is scored; resolves once written. Rejects
   * with `DB_INTEGRITY` for an unknown game or profile, a duplicate (game, seq) or a value a CHECK
   * refuses; with `DB_WRITE_FULL` / `DB_WRITE_FAILED` for storage failures.
   */
  insert(gameId: number, profileId: number, attempt: AttemptRecord): Promise<void>;
  /** Ordered by seq. */
  listForGame(gameId: number): Promise<StoredAttempt[]>;
}

/** The serialized async write queue (§6.7): jobs run one at a time in enqueue order. */
export interface WriteQueue {
  /** Runs `job` after every earlier job has settled; a failed job never blocks later ones. */
  enqueue<T>(job: () => Promise<T>): Promise<T>;
  /** Resolves when every job enqueued so far has settled. */
  drain(): Promise<void>;
  /** Jobs enqueued and not yet settled. */
  readonly pending: number;
}

// ------------------------------------------------------------------------------- settings (C10)

/**
 * Gate failure state (A15, A39): `misses` = wrong entries since the last cooldown or success
 * (3 start a cooldown and reset it to 0); `lockouts` = cooldowns started since the last success
 * (1 → 30 s, 2 → 2 min, 3 or more → 10 min). A correct entry clears both.
 */
export interface GateFailures {
  readonly misses: number;
  readonly lockouts: number;
}

/** `app_setting` keys and their JSON value shapes (§7.1). */
export interface AppSettings {
  /** Set once the first-run flow is done (§8.2 Welcome). */
  onboarding_done: boolean;
  /** Profile opened last (§8.2 Startup). */
  last_profile_id: number;
  gate_failures: GateFailures;
  /** Wall-clock epoch ms when the current cooldown ends (A39). */
  gate_locked_until: number;
  /** Set before a restore and cleared after; found set at launch → safe mode (A41, §7.5). */
  restore_in_progress: boolean;
}

export type SettingKey = keyof AppSettings;

/** The only settings a backup restore may import (§7.5 check 5). Gate state never. */
export type BackupSettingKey = Extract<SettingKey, 'onboarding_done' | 'last_profile_id'>;

export interface SettingsRepo {
  /** null when unset. */
  get<K extends SettingKey>(key: K): Promise<AppSettings[K] | null>;
  set<K extends SettingKey>(key: K, value: AppSettings[K]): Promise<void>;
  remove(key: SettingKey): Promise<void>;
}

// ------------------------------------------------------------------------------- backup read (C5 v2)

/**
 * Every row a JSON backup, an undo snapshot or the CSV export needs (§7.5, A21, A39, A41, A43),
 * read as one consistent snapshot. Rows use the same domain shapes as the repositories above; the
 * export stream maps them to the §7.5 file format. Each list is ordered by id.
 *
 * `settings` holds only the backup whitelist (§7.5 check 5): gate state (`gate_failures`,
 * `gate_locked_until`) and `restore_in_progress` are never read into a backup. An unset key, or a
 * stored value that no longer parses, is absent.
 */
export interface BackupRows {
  readonly profiles: readonly Profile[];
  readonly gameCards: readonly GameCard[];
  readonly games: readonly Game[];
  readonly attempts: readonly StoredAttempt[];
  readonly settings: Readonly<Partial<Pick<AppSettings, BackupSettingKey>>>;
}

/** Read side of backup and export (§7.5). Restore and Delete all arrive with Increment 4. */
export interface BackupRepo {
  /**
   * Runs on the write queue, so it sees every write enqueued before it, and reads all tables in
   * one transaction (a consistent snapshot). Rejects with a typed code only (`DB_WRITE_FAILED`
   * when the read fails); never with row values (§6.13).
   */
  readAll(): Promise<BackupRows>;
}

// ------------------------------------------------------------------------------- query rows (§7.3, §4.8)

/** Q1 results summary. */
export interface Q1Row {
  readonly outcome: Outcome;
  readonly n: number;
  readonly pts: number;
}

/** Q2 time-per-problem bins; bin −1 = "ran out" (timed out). */
export interface Q2Row {
  readonly bin: number;
  readonly outcome: Outcome;
  readonly n: number;
}

/** Q3 ten slowest problems (response_ms DESC, seq ASC). */
export interface Q3Row {
  readonly seq: number;
  readonly op: Op;
  readonly left_operand: number;
  readonly right_operand: number;
  readonly correct_answer: number;
  readonly given_answer: number | null;
  readonly outcome: Outcome;
  readonly response_ms: number;
}

/** Q4 skipped, wrong and timed-out problems (by seq). */
export type Q4Row = Omit<Q3Row, 'response_ms'>;

/** Q5 previous best (inside the completion transaction). */
export interface Q5Row {
  readonly prev_best: number | null;
}

/** Q6 history series per mode. The counts are NULL for a completed game with no attempts. */
export interface Q6Row {
  readonly id: number;
  readonly started_at: number;
  readonly config_key: string;
  readonly score: number;
  readonly record_state: RecordState;
  readonly versus_result: VersusResult | null;
  readonly n_right: number | null;
  readonly n_wrong: number | null;
  readonly n_skipped: number | null;
  readonly best_so_far: number;
}

/** Q7 lifetime totals (completed games only). */
export interface Q7Row {
  readonly outcome: Outcome;
  readonly n: number;
}

/** Q8 familiarity grid for one operation; median_ms is NULL with no right answers. */
export interface Q8Row {
  readonly fact_row: number;
  readonly fact_col: number;
  readonly n: number;
  readonly n_right: number;
  readonly median_ms: number | null;
}

/** Q9 per-fact rows (§4.8); the engine snapshot uses the same shape. */
export type Q9Row = FactAttemptRow;

/** Q10 pace baseline (§4.8). */
export type Q10Row = PaceRow;

/** Read-side analytics (§7.3): hand-written SQL with bound parameters only. */
export interface QueriesRepo {
  resultsSummary(gameId: number): Promise<Q1Row[]>;
  /** Bin width and last bin come from `engine/histogram.ts`. */
  timeHistogram(gameId: number, binMs: number, lastBin: number): Promise<Q2Row[]>;
  slowest(gameId: number): Promise<Q3Row[]>;
  misses(gameId: number): Promise<Q4Row[]>;
  /** Q5: best completed score for (profile, config key), excluding `gameId`. */
  previousBest(profileId: number, configKey: string, gameId: number): Promise<number | null>;
  /** Best completed score for an exact setup (setup summary, card labels "Best 50", §8.2). */
  bestScore(profileId: number, configKey: string): Promise<number | null>;
  history(profileId: number, mode: Mode): Promise<Q6Row[]>;
  lifetimeTotals(profileId: number): Promise<Q7Row[]>;
  familiarity(profileId: number, op: Op): Promise<Q8Row[]>;
  factRows(profileId: number, op: Op): Promise<Q9Row[]>;
  paceRows(profileId: number, op: Op): Promise<Q10Row[]>;
}

/** Everything the app reads and writes, built once at startup (03b) or in memory (test/fakes). */
export interface Repos {
  readonly profiles: ProfilesRepo;
  readonly cards: CardsRepo;
  readonly games: GamesRepo;
  readonly attempts: AttemptsRepo;
  readonly settings: SettingsRepo;
  readonly queries: QueriesRepo;
  /** C5 v2 (Increment 2): backup and export reads (§7.5). */
  readonly backup: BackupRepo;
  readonly writeQueue: WriteQueue;
}

/** Re-exported for repository implementations. */
export type { PickReason, Points };
