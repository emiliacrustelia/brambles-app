// STATIC PREVIEW (step 03c): the play layout of PLAN §8.2 from fixture GameView data. Typing,
// Pause/Resume and ✓ work locally so the look and feel can be checked in the development build.
// Day 4 (step 04) replaces the fixture with the engine-driven session.
import { useMemo, useState } from 'react';
import type { Digit, GameView } from '@/engine/game/types';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useAppFonts } from '@/theme/fonts';
import { applyBackspace, applyDigit, canSubmit } from '@/ui/game/entry';
import { PlayLayout } from '@/ui/game/PlayLayout';

const FIXTURE: GameView = {
  phase: 'answering',
  mode: 'sprint',
  entry: '',
  canSubmit: false,
  problem: { seq: 1, op: 'div', left: 56, right: 8 },
  feedback: null,
  score: 24,
  right: 8,
  wrong: 0,
  skipped: 0,
  timedOut: 0,
  npc: null,
  countdownRemainingMs: null,
  gameRemainingMs: 134_000,
  gameTotalMs: 300_000,
  problemRemainingMs: null,
  problemTotalMs: null,
  progress: null,
  pause: { pausedWallMs: 0, capMs: 600_000, overCap: false },
  abandonReason: null,
};

const clock = { now: () => performance.now() };

function Preview() {
  const [entry, setEntry] = useState('');
  const [paused, setPaused] = useState(false);
  const [feedback, setFeedback] = useState<GameView['feedback']>(null);

  const view = useMemo<GameView>(
    () => ({
      ...FIXTURE,
      phase: paused ? 'paused' : feedback ? 'feedback' : 'answering',
      entry,
      canSubmit: canSubmit(entry),
      feedback,
    }),
    [entry, paused, feedback],
  );

  const submit = () => {
    const given = Number(entry);
    setFeedback(
      given === 7
        ? { outcome: 'right', points: 3, correctAnswer: 7, givenAnswer: given, canContinue: true }
        : { outcome: 'wrong', points: -1, correctAnswer: 7, givenAnswer: given, canContinue: true },
    );
  };
  const clear = () => {
    setFeedback(null);
    setEntry('');
  };

  return (
    <PlayLayout
      view={view}
      clock={clock}
      onDigit={(d: Digit) => (feedback ? undefined : setEntry((e) => applyDigit(e, d)))}
      onBackspace={() => setEntry((e) => applyBackspace(e))}
      onSubmit={submit}
      onSkip={clear}
      onPause={() => setPaused(true)}
      onResume={() => {
        setPaused(false);
        clear();
      }}
      onEndGame={() => setPaused(false)}
    />
  );
}

export default function Play() {
  const [loaded, error] = useAppFonts();
  if (!loaded && !error) return null;
  return (
    <ThemeProvider pref="auto" lightTheme="sunnySquares">
      <Preview />
    </ThemeProvider>
  );
}
