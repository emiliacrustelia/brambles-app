// English strings (PLAN §8.2, §10). Streams add their own top-level groups; merge keeps both.
// Group `numberWords` feeds the gate challenge (A15): the number is shown in words, never digits.

export const numberWords = {
  ones: [
    'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
  ],
  tens: ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'],
  hundred: 'hundred',
  thousand: 'thousand',
} as const;

export const gate = {
  title: 'Grown-ups only',
  prompt: 'Grown-ups only: type this number',
  stepUpPrompt: 'Type this longer number to continue',
  entryLabel: 'Number you typed',
  entryEmpty: 'Nothing typed yet',
  cancel: 'Cancel',
  loading: 'Loading',
  wrong: 'Not quite. Here is a new number.',
  cooldown: (time: string) => `Please wait ${time} before trying again.`,
  cooldownLabel: (time: string) => `Locked. Try again in ${time}.`,
  keyDelete: 'Delete last digit',
  keySubmit: 'Check number',
} as const;

export const welcome = {
  title: 'Math Facts',
  line1: 'Practise adding, subtracting, multiplying and dividing, one fact at a time.',
  line2: 'Everything stays on this device.',
  line3: 'A grown-up sets up the games.',
  setUp: 'Set up (grown-up)',
} as const;

export const picker = {
  title: 'Who is playing?',
  grownUps: 'Grown-ups',
  tileLabel: (nickname: string, colour: string, glyph: string) => `${nickname}, ${colour} ${glyph}`,
} as const;

export const childHome = {
  hi: (nickname: string) => `Hi, ${nickname}`,
  playAgain: 'Play again',
  games: 'Your games',
  empty: 'Ask a grown-up to set up a game',
  switchPlayer: 'Switch player',
  grownUps: 'Grown-ups',
  best: (score: number | null) => (score === null ? 'Best —' : `Best ${score}`),
} as const;

export const modes = {
  sprint: 'Sprint',
  countdown: 'Countdown',
  versus: 'Versus',
} as const;

export const opSymbols = { add: '+', sub: '−', mul: '×', div: '÷' } as const;
export const opNames = { add: 'Add', sub: 'Subtract', mul: 'Multiply', div: 'Divide' } as const;

export const parent = {
  title: 'Grown-ups',
  addFirst: 'Add your first child',
  addChild: 'Add child',
  limitReached: 'You can add up to 8 children.',
  newGame: 'New game',
  edit: 'Edit',
  settings: 'Settings',
  lock: 'Lock',
  childList: 'Children',
  backToChild: 'Back to the child area',
} as const;

export const profileForm = {
  titleNew: 'Add a child',
  titleEdit: 'Edit child',
  nickname: 'Nickname',
  nicknameHint: 'Use a nickname, not a full name',
  colour: 'Colour',
  shape: 'Shape',
  haptics: 'Vibration feedback',
  save: 'Save',
  cancel: 'Cancel',
  errors: {
    empty: 'Type a nickname.',
    too_long: 'Use 16 characters or fewer.',
    bad_chars: 'Use letters, numbers or emoji only.',
    duplicate: 'Another child already has this nickname.',
    limit: 'You can add up to 8 children.',
  },
} as const;

export const colourNames = {
  slate: 'slate',
  sky: 'sky blue',
  teal: 'teal',
  green: 'green',
  gold: 'gold',
  orange: 'orange',
  purple: 'purple',
  pink: 'pink',
} as const;

export const glyphNames = {
  circle: 'circle',
  square: 'square',
  triangle: 'triangle',
  star: 'star',
  diamond: 'diamond',
  heart: 'heart',
  moon: 'moon',
  hexagon: 'hexagon',
} as const;

export const setup = {
  title: (nickname: string) => `New game for ${nickname}`,
  mode: 'Game type',
  modeLines: {
    sprint: 'Answer as many as you can before time runs out.',
    countdown: 'Twenty problems, each with its own time limit.',
    versus: 'Play against the computer for 5 minutes.',
  },
  sprintLength: 'Length',
  minutes: (n: number) => `${n} min`,
  countdownSeconds: 'Seconds per problem',
  seconds: (n: number) => `${n} s`,
  twentyProblems: '20 problems',
  screenReaderHint: 'With a screen reader, 10 seconds or more is a good start.',
  opponent: 'Opponent',
  opponentNames: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  opponentLines: {
    easy: 'Takes about 6 s. Right about 4 in 10. Skips often.',
    medium: 'Takes about 4 s. Right about 6 in 10. Sometimes skips.',
    hard: 'Takes about 3 s. Right about 8 in 10. Rarely skips.',
  },
  operations: 'Operations',
  pickAtLeastOne: 'Pick at least one',
  summary: 'Right +3 · Skip 0 · Wrong −1',
  bestForSetup: (best: number | null) => (best === null ? 'Best for this setup: —' : `Best for this setup: ${best}`),
  startNow: 'Start now',
  saveForLater: 'Save for later',
  more: (what: string) => `More ${what}`,
  fewer: (what: string) => `Fewer ${what}`,
} as const;

export const settings = {
  title: 'Settings',
  haptics: (nickname: string) => `Vibration for ${nickname}`,
  version: 'App version',
  lock: 'Lock parent area',
  noChildren: 'No children yet.',
} as const;
