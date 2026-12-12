// The engine-driven play screen (PLAN §6.6 Play, §8.2 Play and Paused, §2.5, §6.9, §6.11, §10.1).
// One screen whose content follows engine state: 3-2-1, answering, feedback, paused. It renders
// `view(state, now, wallNow)` and sends every input to the SessionStore; the engine decides from
// timestamps. Timers alive during play: the store's one wake-up timer, plus one display timeout
// (usePlayClock while answering, the 3-2-1 tick here during the countdown). No intervals (A33).
//   - Leaving the `active` AppState sends PAUSE; nothing auto-resumes (§6.11).
//   - Android Back sends PAUSE (§6.6); swipe-back is off in the play stack.
//   - Keep-awake and the frame-rate request are held during the 3-2-1 and play only (§2.5, A32).
//   - Finished: wait for the write queue, then replace with results (§6.6).
// Changes here need the `human-reviewed` label.
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { AccessibilityInfo, BackHandler, Platform } from 'react-native';
import { useStore } from 'zustand';
import { nextDisplayChangeMs } from '@/engine/game/display';
import { view as viewOf } from '@/engine/game/selectors';
import type { Digit, GameView, Phase } from '@/engine/game/types';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { feedbackAnnouncement } from '@/ui/game/FeedbackLine';
import { PlayLayout } from '@/ui/game/PlayLayout';
import { spokenProblem } from '@/ui/game/problemText';
import type { SessionStore } from '@/state/types';
import { useServices } from '../services';

/** Phases that hold keep-awake and the 60 Hz request (§2.5, §6.9). */
const LIVE: readonly Phase[] = ['countdown', 'answering', 'feedback'];

export function PlayScreen({ gameId }: { gameId: number }) {
  const { session, platform, appStore } = useServices();
  const state = useStore(session, (s) => s.state);
  const start = useStore(session, (s) => s.start);
  const themeId = useStore(session, (s) => s.themeId);
  const [tick, bump] = useReducer((n: number) => n + 1, 0);

  const mine = state !== null && start !== null && start.gameId === gameId;
  // One clock reading per view, kept with it so the timer counts from that moment (§6.9).
  const read = useMemo<{ view: GameView; at: number } | null>(
    () => {
      if (!mine) return null;
      const at = platform.clock.now();
      return { view: viewOf(state, at, platform.wallClock.now()), at };
    },
    // `tick` re-reads the view at the next visible change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mine, state, tick, platform],
  );
  const view = read?.view ?? null;
  const phase = view?.phase ?? null;
  const profileId = start?.profileId ?? null;

  const send = useCallback<SessionStore['send']>((event) => session.getState().send(event), [session]);
  const now = useCallback(() => platform.clock.now(), [platform.clock]);
  const wallNow = useCallback(() => platform.wallClock.now(), [platform.wallClock]);

  // START once the screen is up, so the 3-2-1 never runs during navigation.
  useEffect(() => {
    if (phase === 'ready') send({ type: 'START', now: now() });
  }, [phase, send, now]);

  // AppState (§6.11): anything but 'active' pauses (a double pause is a no-op in the engine).
  // Coming back re-reads the view, so the pause screen shows the cap state if it was passed.
  useEffect(() => {
    if (!mine) return undefined;
    return platform.appState.subscribe((next) => {
      if (next !== 'active') send({ type: 'PAUSE', now: now(), wallNow: wallNow() });
      else bump();
    });
  }, [mine, platform.appState, send, now, wallNow]);

  // Android Back opens the pause screen instead of leaving (§2.5, §6.6).
  useEffect(() => {
    if (!mine) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      send({ type: 'PAUSE', now: now(), wallNow: wallNow() });
      return true;
    });
    return () => sub.remove();
  }, [mine, send, now, wallNow]);

  // The 3-2-1 numbers: one timeout for the next second (A33). Answering is usePlayClock's.
  useEffect(() => {
    if (view === null || view.phase !== 'countdown') return undefined;
    const delay = nextDisplayChangeMs(view);
    if (delay === null) return undefined;
    const handle = setTimeout(bump, delay);
    return () => clearTimeout(handle);
  }, [view]);

  // Keep-awake and the frame-rate request: countdown and play only (§2.5, §6.11, A32).
  const live = phase !== null && LIVE.includes(phase);
  useEffect(() => {
    if (!live) return undefined;
    void platform.keepAwake.activate();
    platform.frameRate.requestPlayRate();
    return () => {
      void platform.keepAwake.deactivate();
      platform.frameRate.release();
    };
  }, [live, platform.keepAwake, platform.frameRate]);

  // Screen readers (§10.1): the new problem in words, politely; feedback (Android also reads the
  // feedback line's live region, so it is announced here on iOS only).
  const seq = view?.problem?.seq ?? null;
  useEffect(() => {
    if (view?.problem && view.phase === 'answering') {
      AccessibilityInfo.announceForAccessibility(spokenProblem(view.problem.op, view.problem.left, view.problem.right));
    }
    // Once per problem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq, phase === 'answering']);
  const outcome = view?.feedback?.outcome ?? null;
  useEffect(() => {
    if (Platform.OS === 'ios' && view?.feedback) AccessibilityInfo.announceForAccessibility(feedbackAnnouncement(view.feedback));
    // Once per feedback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq, outcome]);

  // Finished: every attempt and the completion are on the write queue; open results once they
  // have settled, replacing play so Back goes home (§6.6).
  const leaving = useRef(false);
  useEffect(() => {
    if (phase !== 'finished' || profileId === null || leaving.current) return;
    leaving.current = true;
    void session
      .getState()
      .settled()
      .then(() =>
        router.replace({
          pathname: '/child/[profileId]/results/[gameId]',
          params: { profileId: String(profileId), gameId: String(gameId) },
        }),
      );
  }, [phase, profileId, gameId, session]);

  // An abandoned game (End game or the pause cap) leaves a one-time notice for the child's home
  // (§8.2 Child home). Killed games are swept at the next launch instead.
  const noticed = useRef(false);
  useEffect(() => {
    if (phase !== 'abandoned' || profileId === null || noticed.current) return;
    noticed.current = true;
    appStore.getState().pushNotice({ kind: 'game_abandoned', profileId });
  }, [phase, profileId, appStore]);

  // Leaving play ends the session; a game still running is ended first (A7), which cannot
  // normally happen because Back pauses and swipe-back is off.
  useEffect(
    () => () => {
      const s = session.getState();
      if (s.start?.gameId !== gameId) return;
      if (s.state && s.state.phase !== 'finished' && s.state.phase !== 'abandoned') {
        s.send({ type: 'END', now: platform.clock.now(), wallNow: platform.wallClock.now() });
      }
      s.end();
    },
    [session, gameId, platform],
  );

  // The key sound follows the theme's `onKey` flag and the profile's sound switch (§6.10); it
  // plays for every digit the engine accepts, right or wrong (it says nothing about the answer),
  // and not for one it ignores (a 4th digit, a second leading 0, or a phase that has moved on).
  const onDigit = useCallback(
    (digit: Digit) => {
      const before = session.getState().state?.entry;
      send({ type: 'DIGIT', digit, now: now() });
      const s = session.getState();
      const sensory = s.start?.sensory;
      if (sensory?.soundOn && sensory.feedback.sound.onKey && s.state?.entry !== before) {
        platform.sound.play('key', sensory.feedback.sound.volume);
      }
    },
    [session, platform.sound, send, now],
  );

  const goHome = useCallback(() => {
    leaving.current = true;
    if (profileId === null) router.replace('/');
    else router.replace({ pathname: '/child/[profileId]', params: { profileId: String(profileId) } });
  }, [profileId]);

  const onEndGame = useCallback(() => {
    const v = session.getState().state;
    if (v !== null && v.phase === 'paused') {
      // Over the cap, OK resumes into the engine's cap check, which abandons as 'pause_cap';
      // otherwise this is the confirmed End game, abandoned as 'user' (§2.5, A7).
      const over = viewOf(v, now(), wallNow()).pause.overCap;
      send(over ? { type: 'RESUME', now: now(), wallNow: wallNow() } : { type: 'END', now: now(), wallNow: wallNow() });
    }
    goHome();
  }, [session, send, now, wallNow, goHome]);

  if (!mine || view === null || themeId === null) {
    // No live session for this game (an app restart, or a stale link): the startup sweep has
    // already marked it abandoned. (The session ends only after this screen unmounts.)
    return <Redirect href="/" />;
  }

  return (
    <ThemeProvider pref={themeId} lightTheme="sunnySquares">
      <PlayLayout
        view={view}
        viewAt={read?.at}
        clock={platform.clock}
        onDigit={onDigit}
        onBackspace={() => send({ type: 'BACKSPACE', now: now() })}
        onSubmit={() => send({ type: 'SUBMIT', now: now() })}
        onSkip={() => send({ type: 'SKIP', now: now() })}
        onContinue={() => send({ type: 'CONTINUE', now: now() })}
        onPause={() => send({ type: 'PAUSE', now: now(), wallNow: wallNow() })}
        onResume={() => send({ type: 'RESUME', now: now(), wallNow: wallNow() })}
        onEndGame={onEndGame}
      />
    </ThemeProvider>
  );
}
