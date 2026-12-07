// English strings (PLAN §6.3, §10). Short second-person sentences, numerals not number words.
// Stream 03c owns the `ui` and `play` blocks; other streams add their own blocks below.
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const en = {
  ui: {
    close: 'Close',
    on: 'On',
    off: 'Off',
    increase: 'Increase',
    decrease: 'Decrease',
    stepperValue: (label: string, value: number) => `${label}, ${value}`,
  },
  play: {
    pause: 'Pause',
    skip: 'Skip',
    delete: 'Delete',
    checkAnswer: 'Check answer',
    digit: (d: number) => `${d}`,
    keypad: 'Number keypad',
    score: 'Score',
    scoreLabel: (score: string) => `Score ${score}`,
    you: 'You',
    versusLabel: (you: string, opp: string, oppName: string, leader: 'you' | 'npc' | 'tie') =>
      `You ${you}, ${oppName} ${opp}. ${
        leader === 'you' ? 'You are ahead.' : leader === 'npc' ? `${oppName} is ahead.` : 'Level.'
      }`,
    answerEntry: (entry: string) => (entry === '' ? 'Answer, empty' : `Answer ${entry}`),
    problemOf: (current: number, total: number) => `Problem ${current} of ${total}`,
    timeLeft: (ms: number) => {
      const total = Math.max(0, Math.ceil(ms / 1000));
      const m = Math.floor(total / 60);
      const s = total % 60;
      const parts = [m > 0 ? plural(m, 'minute', 'minutes') : null, s > 0 || m === 0 ? plural(s, 'second', 'seconds') : null];
      return `${parts.filter(Boolean).join(' ')} left`;
    },
    answerIs: (answer: number) => `Answer: ${answer}`,
    announceRight: 'Right, plus 3',
    announceWrong: (answer: number) => `Answer: ${answer}. Minus 1`,
    announceSkipped: (answer: number) => `Answer: ${answer}. 0 points`,
    announceTimedOut: (answer: number) => `Time is up. Answer: ${answer}. 0 points`,
    outcomeRight: 'Right',
    outcomeWrong: 'Not this time',
    outcomeSkipped: 'Skipped',
    outcomeTimedOut: 'Time ran out',
    countdownNumber: (n: number) => `${n}`,
    paused: 'Paused',
    pausedScore: (score: string) => `Score ${score}`,
    resume: 'Resume',
    endGame: 'End game',
    endConfirmTitle: 'End this game?',
    endConfirmBody: 'Your answers so far are kept.',
    endConfirm: 'End game',
    keepPlaying: 'Keep playing',
    pauseCapMessage: 'The game was paused for a long time, so it ended.',
    pauseCapOk: 'OK',
  },
} as const;

export type Strings = typeof en;
