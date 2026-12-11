// The live game (PLAN §6.5, C6): one engine state, one reducer, `send(event)`. A plain Zustand
// vanilla store, so the AppState listener, the wake-up timer and the effect runner call it
// without React; screens subscribe with selectors.
//
// One wake-up timer (§6.5, §6.11): it only nudges the engine with WAKE at the next deadline, and
// the engine decides from timestamps, never from how late the timer fired. A new scheduleWake
// replaces the old one; the timer is cleared when the game finishes, is abandoned or ends.
// Changes here need the `human-reviewed` label.
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { QueriesRepo, Repos } from '@/db/types';
import { createGame, defaultDeps, step } from '@/engine/game/step';
import type { EngineDeps, GameConfig, GameOptions } from '@/engine/game/types';
import type { FactStatsSnapshot } from '@/engine/selector';
import type { Clock, HapticsAdapter, SoundAdapter } from '@/platform/types';
import type { ThemeId } from '@/theme/themes';
import { createEffectRunner } from './effects';
import type { CreateEffectRunner, SessionStart, SessionStore } from './types';

/** The C6 SessionStore plus the theme frozen for this game at its start (A35). */
export interface PlaySession extends SessionStore {
  /** The resolved theme the game was started with; null without a game. */
  readonly themeId: ThemeId | null;
}

export type SessionStoreApi = StoreApi<PlaySession>;

export interface SessionStoreDeps {
  readonly clock: Clock;
  readonly repos: Pick<Repos, 'attempts' | 'games' | 'writeQueue'>;
  readonly haptics: HapticsAdapter;
  readonly sound: SoundAdapter;
  /** The engine's dependencies: the Versus NPC model (§5). */
  readonly engine?: EngineDeps;
  /** Injected in tests; the app uses the real runner. */
  readonly createRunner?: CreateEffectRunner;
}

export function createSessionStore(deps: SessionStoreDeps): SessionStoreApi {
  const engine = deps.engine ?? defaultDeps;
  let wake: ReturnType<typeof setTimeout> | undefined;

  const clearWake = () => {
    if (wake !== undefined) clearTimeout(wake);
    wake = undefined;
  };

  // Assigned once the store exists; the wake-up timer sends to it.
  let store: SessionStoreApi | undefined;

  const scheduleWake = (atNow: number) => {
    clearWake();
    wake = setTimeout(
      () => {
        wake = undefined;
        store?.getState().send({ type: 'WAKE', now: deps.clock.now() });
      },
      Math.max(0, atNow - deps.clock.now()),
    );
  };

  const run = (deps.createRunner ?? createEffectRunner)({
    repos: deps.repos,
    haptics: deps.haptics,
    sound: deps.sound,
    clock: deps.clock,
    scheduleWake,
  });

  const created = createStore<PlaySession>()((set, get) => ({
    state: null,
    start: null,
    themeId: null,

    begin(config: GameConfig, start: SessionStart, stats: FactStatsSnapshot, options: GameOptions) {
      clearWake();
      set({
        state: createGame(config, { gameId: start.gameId, seed: start.seed }, stats, deps.clock.now(), options),
        start,
        themeId: null,
      });
    },

    send(event) {
      const { state: cur, start } = get();
      if (cur === null || start === null) return;
      const { state, effects } = step(cur, event, engine);
      if (state !== cur) set({ state });
      for (const effect of effects) run(effect, { start, state });
      if (state.phase === 'finished' || state.phase === 'abandoned') clearWake();
    },

    end() {
      clearWake();
      set({ state: null, start: null, themeId: null });
    },

    settled() {
      return deps.repos.writeQueue.drain();
    },
  }));
  store = created;
  return created;
}

/**
 * Starts the session for a game row that already exists, with the theme resolved for it (A35).
 * The play screen sends START once it is on screen, so the 3-2-1 never runs during navigation.
 */
export function beginSession(
  store: SessionStoreApi,
  args: { config: GameConfig; start: SessionStart; stats: FactStatsSnapshot; options: GameOptions; themeId: ThemeId },
): void {
  store.getState().begin(args.config, args.start, args.stats, args.options);
  store.setState({ themeId: args.themeId });
}

/** The empty snapshot: the shuffle bag (focus Off) ignores the rows (§4.8). */
export function emptyFactStats(startedAt: number): FactStatsSnapshot {
  return { startedAt, byOp: {} };
}

/**
 * The fact-stats snapshot for a game (§4.8 "Snapshot and replay"): Q9 and Q10 once per chosen
 * operation, run before the countdown, so it reflects exactly the attempts stored before the
 * game's first attempt. `startedAt` is `game.started_at`. Focus Off needs no rows (the bag ignores
 * them), so it skips the queries.
 */
export async function loadFactStats(
  queries: Pick<QueriesRepo, 'factRows' | 'paceRows'>,
  profileId: number,
  config: GameConfig,
  startedAt: number,
): Promise<FactStatsSnapshot> {
  if (config.focus === 'off') return emptyFactStats(startedAt);
  const entries = await Promise.all(
    config.ops.map(async (op) => {
      const [facts, pace] = await Promise.all([queries.factRows(profileId, op), queries.paceRows(profileId, op)]);
      return [op, { facts, pace }] as const;
    }),
  );
  return { startedAt, byOp: Object.fromEntries(entries) };
}
