// Play layout (PLAN §8.2), top to bottom: pause + timer + score; problem; answer slot; feedback
// line; Skip; keypad. Positions are the same in every theme (§10.2). Props are a GameView plus
// handlers, so the static preview (step 03c) and the engine-driven screen (step 04) share it.
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { announce } from '@/a11y/announce';
import type { Digit, GameView } from '@/engine/game/types';
import { en } from '@/i18n/en';
import type { Clock } from '@/platform/types';
import type { Theme } from '@/theme/themes';
import { useThemeControls } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Screen } from '@/ui/primitives/Screen';
import { FontScaleCapContext, PLAY_FONT_SCALE_CAP } from '@/ui/primitives/Text';
import { AnswerSlot, CountdownProgress, Keypad, OpponentBadge, Timer } from '@/ui/variants';
import { CountdownOverlay } from './CountdownOverlay';
import { FeedbackLine } from './FeedbackLine';
import { KEYPAD_FRAME_HEIGHT } from './keypadFrame';
import { PauseOverlay } from './PauseOverlay';
import { PauseButton, SkipButton } from './PlayButtons';
import { ProblemLine } from './ProblemLine';
import { Scoreboard } from './Scoreboard';
import { TimeReadout } from './TimeReadout';
import { usePlayClock } from './usePlayClock';

export interface PlayLayoutProps {
  view: GameView;
  /** Clock time at which `view` was computed; the timer counts from it (§6.9: timestamps only). */
  viewAt?: number;
  clock: Clock;
  onDigit: (digit: Digit) => void;
  onBackspace: () => void;
  onSubmit: () => void;
  onSkip: () => void;
  onPause: () => void;
  onResume: () => void;
  onEndGame: () => void;
  /** A tap anywhere during feedback continues after 0.5 s (§2.1); the engine ignores earlier taps. */
  onContinue?: () => void;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
    timer: { flex: 1 },
    scores: { alignItems: 'flex-end', gap: t.spacing.xxs },
    // Versus: the scoreboard gets its own row so the timer keeps the Sprint width (step 06).
    versusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.spacing.sm, paddingTop: t.spacing.sm },
    problem: { flex: 1, justifyContent: 'center', gap: t.spacing.lg },
    skipRow: { alignItems: 'center', paddingVertical: t.spacing.sm },
    progress: { paddingTop: t.spacing.sm },
    // Same height in every theme, keys at the bottom: Skip and ✓ never move (§10.2).
    keypadFrame: { height: KEYPAD_FRAME_HEIGHT, justifyContent: 'flex-end' },
    continue: { ...StyleSheet.absoluteFill },
  });

export function PlayLayout({ view, viewAt, clock, onDigit, onBackspace, onSubmit, onSkip, onPause, onResume, onEndGame, onContinue }: PlayLayoutProps) {
  const s = useThemedStyles(factory);
  const { lockTheme, unlockTheme } = useThemeControls();
  const progress = useSharedValue(1);

  // The theme stays fixed from the 3-2-1 until results (A35).
  useEffect(() => {
    lockTheme();
    return unlockTheme;
  }, [lockTheme, unlockTheme]);

  const isCountdownMode = view.mode === 'countdown';
  const totalMs = (isCountdownMode ? view.problemTotalMs : view.gameTotalMs) ?? 0;
  const remainingMs = (isCountdownMode ? view.problemRemainingMs : view.gameRemainingMs) ?? 0;
  const answering = view.phase === 'answering';
  const seconds = usePlayClock({
    clock,
    progress,
    totalMs,
    remainingMs,
    asOf: viewAt,
    running: answering,
    mode: isCountdownMode ? 'continuous' : 'stepped',
    onMinute: (n) => announce(en.a11y.minutesLeft(n)),
  });

  const fb = view.feedback;
  // The pause cap (§2.5): shown before Resume once the running pause passes 10 minutes (the view
  // was computed with the wall clock), and after the engine abandoned the game for it.
  const capReached = view.abandonReason === 'pause_cap' || (view.phase === 'paused' && view.pause.overCap);
  const slotState = fb?.outcome === 'right' ? 'right' : fb?.outcome === 'wrong' ? 'wrong' : 'idle';

  return (
    <FontScaleCapContext.Provider value={PLAY_FONT_SCALE_CAP}>
    <Screen>
      <View style={s.header} testID="play-header">
        <PauseButton onPress={onPause} />
        <View style={s.timer}>
          <Timer totalMs={totalMs} remainingMs={remainingMs} running={answering} progress={progress} onPausePress={answering ? onPause : undefined} accessibilityLabel={en.play.timeLeft(seconds * 1000)} />
        </View>
        <TimeReadout seconds={seconds} />
        {view.npc ? null : (
          <View style={s.scores}>
            <Scoreboard score={view.score} npc={null} />
          </View>
        )}
      </View>
      {view.npc ? (
        <View style={s.versusRow} testID="versus-row">
          <Scoreboard score={view.score} npc={view.npc} />
          <OpponentBadge context="scoreboard" />
        </View>
      ) : null}
      {view.progress ? (
        <View style={s.progress}>
          <CountdownProgress current={view.progress.current} total={view.progress.total} accessibilityLabel={en.play.problemOf(view.progress.current, view.progress.total)} />
        </View>
      ) : null}

      <View style={s.problem}>
        {view.problem ? <ProblemLine op={view.problem.op} left={view.problem.left} right={view.problem.right} /> : null}
        <AnswerSlot entry={view.entry} state={slotState} />
        <FeedbackLine key={view.problem?.seq ?? 0} feedback={fb} />
      </View>

      <View style={s.skipRow}>
        <SkipButton onPress={onSkip} disabled={!answering} />
      </View>
      <View style={s.keypadFrame} testID="keypad-frame">
        <Keypad onDigit={onDigit} onBackspace={onBackspace} onSubmit={onSubmit} submitDisabled={!view.canSubmit} disabled={!answering} />
      </View>

      {view.phase === 'feedback' && onContinue ? (
        <Pressable style={s.continue} onPress={onContinue} accessibilityRole="button" accessibilityLabel={en.play.continue} testID="feedback-continue" />
      ) : null}
      {view.phase === 'countdown' ? <CountdownOverlay remainingMs={view.countdownRemainingMs ?? 3000} /> : null}
      {view.phase === 'paused' || view.abandonReason === 'pause_cap' ? (
        <PauseOverlay score={view.score} onResume={onResume} onEndGame={onEndGame} capReached={capReached} />
      ) : null}
    </Screen>
    </FontScaleCapContext.Provider>
  );
}
