/**
 * themes.ts: design tokens for the math facts game (React Native + Expo, TypeScript).
 *
 * All four themes share one shape (`Theme`). Screens and components read tokens from the
 * active theme and never hard-code colors, fonts, radii or timings. The child (or a parent)
 * picks a theme in the profile settings; scores, records and history do not depend on it.
 *
 *   squaredPaper  "Squared Paper"  light, exercise-book squared paper
 *   cairn         "Cairn"          light, river stones and lichen
 *   lanternHour   "Lantern Hour"   DARK theme, blue-grey dusk with amber highlights
 *   sunnySquares  "Sunny Squares"  light, the playful take on squared paper
 *
 * ---------------------------------------------------------------------------------------
 * COMPONENT VARIANTS
 * Where a theme changes a component's structure rather than only its tokens, the theme
 * names a variant in `theme.variants` and the component switches on it:
 *
 *   <AnswerSlot>         variants.answerSlot     'digitSquares' | 'stoneSlot' | 'pill'
 *       digitSquares: three bordered squares, one digit each (answers go up to 144)
 *       stoneSlot:    one hollow (inset-shadow) pebble holding the whole answer
 *       pill:         one outlined pill holding the whole answer, with a caret
 *   <Timer>              variants.timerStyle     'bar' | 'pebbles' | 'ring'
 *       bar:     shrinking horizontal bar (Sprint/Versus clock, Countdown per-problem time)
 *       pebbles: one pebble per second that empties stepwise (motion.timerUpdate = 'perSecond')
 *       ring:    waning circular arc around the clock; tapping the ring pauses the game
 *   <Keypad> / <Key>     variants.keyShape       'square' | 'pebble' | 'circle' | 'chunkyRounded'
 *       pebble: cycles radii.keyCorners per key so each stone differs slightly
 *       circle: fixed-diameter round keys (layout.keyHeight is the diameter)
 *   <CountdownProgress>  variants.progressStyle  'counter' | 'pebblePath' | 'starPath'
 *       counter: "Problem 8 of 20" text only; pebblePath / starPath: 20 marks, filled as you go
 *   <HeatMapCell>        variants.heatCellShape  'square' | 'pebble' | 'circle' | 'rounded'
 *   <AnswerFeedback>     variants.feedbackMotion 'pencil' | 'settle' | 'fade' | 'hop'
 *       pencil: check stroke draws on; a wrong answer gets a soft strike-through, correct fact beside it
 *       settle: stone nods once (4 px); correct answer appears "engraved" below
 *       fade:   cross-fade only, nothing moves
 *       hop:    answer squares hop 4 px once; tilted digits settle level on a wrong answer
 *   <ScreenBackground>   variants.background     'plain' | 'grid' | 'wobblyGrid'
 *       grid / wobblyGrid use colors.gridLine and layout.gridSize (child play/results screens only;
 *       parent screens always use 'plain')
 *   <Decorations>        variants.decoration     'none' | 'doodles'
 *       doodles: small generic paper tape, star and cloud doodles; never on the play area
 *   <OpponentBadge>      variants.opponent       { name, icon: 'robot' | 'owl' }  (Versus mode NPC)
 * ---------------------------------------------------------------------------------------
 *
 * Fonts (load with expo-font / useFonts before first render):
 *   @expo-google-fonts/atkinson-hyperlegible   AtkinsonHyperlegible_400Regular, _700Bold
 *   @expo-google-fonts/nunito                  Nunito_600SemiBold, _800ExtraBold, _900Black
 *   @expo-google-fonts/lexend                  Lexend_400Regular, _500Medium
 *   @expo-google-fonts/fredoka                 Fredoka_500Medium, _600SemiBold
 * On Android a custom font's weight lives in the family name, so components should set
 * `fontFamily` from `typography.fonts` and treat `typography.weights` as the iOS/system
 * fallback only. Always set `fontVariant: typography.fontVariant` on numerals (tabular figures).
 *
 * Shadows: `boxShadow` strings target React Native 0.76+ with the New Architecture (Expo SDK 52+),
 * which supports inset and multiple shadows. The iOS `shadow*` and Android `elevation` fields are
 * the fallback for older runtimes; inset shadows have no fallback (opacity 0) and flat offset
 * shadows cannot be expressed with `elevation` (0), so draw those with an offset View if needed.
 *
 * Accessibility contract (all themes): text and numerals meet WCAG AA against background and
 * surface; status colors are never used alone (always paired with check / arrow / cross icons,
 * wrong bars are hatched); tap targets are at least layout.minTapTarget; honour the OS
 * reduce-motion setting by replacing all movement with motion.reducedMotion.
 */

// ------------------------------------------------------------------------------- primitives

export type ThemeId = 'squaredPaper' | 'cairn' | 'lanternHour' | 'sunnySquares';

/** A 6-digit hex color, e.g. '#2B3135'. */
export type Hex = `#${string}`;

/** React Native compatible font weight strings. */
export type FontWeight = '300' | '400' | '500' | '600' | '700' | '800' | '900';

/** Cubic-bezier control points, usable with Reanimated `Easing.bezier(...points)`. */
export type Bezier = readonly [number, number, number, number];

/** Border radii for [topLeft, topRight, bottomRight, bottomLeft]. */
export type Corners = readonly [number, number, number, number];

/** Five heat-map stops ordered slow / weak to fast / strong. */
export type HeatStops = readonly [Hex, Hex, Hex, Hex, Hex];

// ------------------------------------------------------------------------------- variants

export type AnswerSlotVariant = 'digitSquares' | 'stoneSlot' | 'pill';
export type TimerVariant = 'bar' | 'pebbles' | 'ring';
export type KeyShapeVariant = 'square' | 'pebble' | 'circle' | 'chunkyRounded';
export type ProgressVariant = 'counter' | 'pebblePath' | 'starPath';
export type HeatCellShapeVariant = 'square' | 'pebble' | 'circle' | 'rounded';
export type FeedbackMotionVariant = 'pencil' | 'settle' | 'fade' | 'hop';
export type BackgroundVariant = 'plain' | 'grid' | 'wobblyGrid';
export type DecorationVariant = 'none' | 'doodles';
export type OpponentIcon = 'robot' | 'owl';

export interface ThemeVariants {
  answerSlot: AnswerSlotVariant;
  timerStyle: TimerVariant;
  keyShape: KeyShapeVariant;
  progressStyle: ProgressVariant;
  heatCellShape: HeatCellShapeVariant;
  feedbackMotion: FeedbackMotionVariant;
  background: BackgroundVariant;
  decoration: DecorationVariant;
  opponent: { name: string; icon: OpponentIcon };
}

// ------------------------------------------------------------------------------- tokens

/** Style for the two special heat-map states. */
export interface HeatCellStyle {
  fill: Hex | 'transparent';
  borderColor: Hex | 'transparent';
  borderWidth: number;
  borderStyle: 'solid' | 'dashed' | 'dotted';
  /** 'hatch' = diagonal 45° lines, 1 px wide every 4 px, drawn in patternColor (use react-native-svg). */
  pattern: 'none' | 'hatch';
  patternColor?: Hex;
  /** Draw as a hollow (inset shadow `shadows.sunken`) instead of a border. */
  inset: boolean;
}

export interface ThemeColors {
  background: Hex;
  surface: Hex;
  /** Pressable things that sit above the surface (keys, stones). */
  raised: Hex;
  /** Hollows and tracks (answer slots, slider tracks). */
  sunken: Hex;
  text: Hex;
  textMuted: Hex;
  textOnAccent: Hex;
  accent: Hex;
  accentSoft: Hex;
  /** Fill for celebratory badges such as "New record". */
  highlight: Hex;
  /** Timer bars, pebbles and progress marks. */
  progressFill: Hex;
  /** Default control border. */
  border: Hex;
  /** Strong outline (answer squares, chunky outlines). */
  outline: Hex;
  gridLine: Hex;
  divider: Hex;
  focusRing: Hex;
  status: {
    correct: Hex;
    wrong: Hex;
    skip: Hex;
    /** Lighter skip tint used for chart fills; pair with the legend. */
    skipSoft: Hex;
  };
  chart: { line: Hex; bar: Hex; gridLine: Hex; axisText: Hex };
  heat: {
    stops: HeatStops;
    /** Wrong more than 20% of the time: white with hatching and an outline. */
    unreliable: HeatCellStyle;
    /** Not attempted yet. */
    unseen: HeatCellStyle;
    selectedRing: Hex;
  };
}

export interface Typography {
  /** Expo font family names (see header comment for packages). */
  fonts: { body: string; bodyStrong: string; display: string; numeral: string };
  sizes: {
    caption: number;
    label: number;
    body: number;
    title: number;
    key: number;
    scoreHud: number;
    answerDigit: number;
    problem: number;
    resultPoints: number;
  };
  /** Line height = size × multiplier. */
  lineHeight: { tight: number; body: number };
  weights: { body: FontWeight; strong: FontWeight; numeral: FontWeight };
  letterSpacing: { body: number; caption: number };
  fontVariant: readonly ['tabular-nums', 'lining-nums'];
}

export interface Radii {
  sm: number;
  md: number;
  lg: number;
  card: number;
  key: number;
  heatCell: number;
  pill: number;
  /** Per-key corner sets, cycled by key index. Uniform themes list a single set. */
  keyCorners: readonly Corners[];
}

export interface BorderWidths {
  hairline: number;
  control: number;
  outline: number;
  focus: number;
}

export interface ShadowToken {
  shadowColor: Hex;
  shadowOffset: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
  /** RN 0.76+ New Architecture `boxShadow`; 'none' when there is no shadow. */
  boxShadow: string;
}

export interface Shadows {
  raised: ShadowToken;
  pressed: ShadowToken;
  sunken: ShadowToken;
  floating: ShadowToken;
}

export interface Spacing {
  xxs: number;
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  xxl: number;
}

export interface Layout {
  screenPaddingX: number;
  minTapTarget: number;
  /** Key height; for keyShape 'circle' this is the diameter. */
  keyHeight: number;
  keyGap: { row: number; column: number };
  /** Grid square size for variants.background 'grid' | 'wobblyGrid'. */
  gridSize: number;
  /** Max tilt for decorative tilted badges, in degrees (0 = none). */
  badgeTiltDeg: number;
}

export interface Motion {
  durations: { press: number; feedback: number; transition: number; screen: number };
  easing: { standard: Bezier; enter: Bezier; exit: Bezier };
  /** How the visible timer updates: smooth, or one step per second (pebbles). */
  timerUpdate: 'continuous' | 'perSecond';
  /** How long the correct fact stays visible after a wrong answer, in ms. */
  wrongAnswerHoldMs: number;
  /** Replacement when the OS reduce-motion setting is on. */
  reducedMotion: 'fade' | 'none';
}

/** Hint for expo-haptics: selection → selectionAsync(); impact* → impactAsync(ImpactFeedbackStyle.*). */
export type HapticHint = 'none' | 'selection' | 'impactLight' | 'impactSoft';
export type SoundSet = 'pencil' | 'stone' | 'chime' | 'pop';

export interface SensoryFeedback {
  sound: {
    set: SoundSet;
    /** 0–1, multiplied with the profile's sound setting. */
    volume: number;
    onKey: boolean;
    onCorrect: boolean;
    /** Kept off in every theme: a wrong answer costs a point but never makes a noise. */
    onWrong: boolean;
    onTimeUp: boolean;
  };
  haptics: { key: HapticHint; correct: HapticHint; wrong: HapticHint; timeUp: HapticHint };
}

export interface Theme {
  id: ThemeId;
  name: string;
  description: string;
  isDark: boolean;
  /** expo-status-bar style. */
  statusBarStyle: 'dark' | 'light';
  colors: ThemeColors;
  typography: Typography;
  radii: Radii;
  borderWidths: BorderWidths;
  shadows: Shadows;
  spacing: Spacing;
  layout: Layout;
  motion: Motion;
  feedback: SensoryFeedback;
  variants: ThemeVariants;
}

// ------------------------------------------------------------------------------- shared values

const TABULAR = ['tabular-nums', 'lining-nums'] as const;

const SPACING: Spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

const NO_SHADOW: ShadowToken = {
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
  boxShadow: 'none',
};

const ROBOT: ThemeVariants['opponent'] = { name: 'Computer', icon: 'robot' };

// ------------------------------------------------------------------------------- themes

const squaredPaper: Theme = {
  id: 'squaredPaper',
  name: 'Squared Paper',
  description: 'A quiet exercise book: graphite and blue pencil on squared paper.',
  isDark: false,
  statusBarStyle: 'dark',
  colors: {
    background: '#EDF0EE',
    surface: '#F7F8F7',
    raised: '#F7F8F7',
    sunken: '#E3E8E6',
    text: '#2B3135',
    textMuted: '#59636A',
    textOnAccent: '#F7F8F7',
    accent: '#3D5D78',
    accentSoft: '#DDE6ED',
    highlight: '#DDE6ED',
    progressFill: '#3D5D78',
    border: '#B4BDC2',
    outline: '#2B3135',
    gridLine: '#DCE2E0',
    divider: '#DCE2E0',
    focusRing: '#3D5D78',
    status: { correct: '#46704F', wrong: '#9A5559', skip: '#6F787E', skipSoft: '#758188' },
    chart: { line: '#3D5D78', bar: '#3D5D78', gridLine: '#DCE2E0', axisText: '#59636A' },
    heat: {
      stops: ['#9AACBB', '#7F94A6', '#647C91', '#4A657C', '#314F68'],
      unreliable: {
        fill: '#FFFFFF', borderColor: '#7F8A91', borderWidth: 1, borderStyle: 'solid',
        pattern: 'hatch', patternColor: '#7F8A91', inset: false,
      },
      unseen: {
        fill: 'transparent', borderColor: '#7E8B93', borderWidth: 1.5, borderStyle: 'dashed',
        pattern: 'none', inset: false,
      },
      selectedRing: '#2B3135',
    },
  },
  typography: {
    fonts: {
      body: 'AtkinsonHyperlegible_400Regular',
      bodyStrong: 'AtkinsonHyperlegible_700Bold',
      display: 'AtkinsonHyperlegible_700Bold',
      numeral: 'AtkinsonHyperlegible_700Bold',
    },
    sizes: { caption: 12, label: 13, body: 15, title: 22, key: 26, scoreHud: 20, answerDigit: 44, problem: 68, resultPoints: 68 },
    lineHeight: { tight: 1.0, body: 1.4 },
    weights: { body: '400', strong: '700', numeral: '700' },
    letterSpacing: { body: 0, caption: 0 },
    fontVariant: TABULAR,
  },
  radii: { sm: 4, md: 6, lg: 6, card: 6, key: 6, heatCell: 0, pill: 999, keyCorners: [[6, 6, 6, 6]] },
  borderWidths: { hairline: 1, control: 1.5, outline: 1.5, focus: 2 },
  shadows: { raised: NO_SHADOW, pressed: NO_SHADOW, sunken: NO_SHADOW, floating: NO_SHADOW },
  spacing: SPACING,
  layout: { screenPaddingX: 16, minTapTarget: 48, keyHeight: 50, keyGap: { row: 8, column: 12 }, gridSize: 14, badgeTiltDeg: 0 },
  motion: {
    durations: { press: 80, feedback: 250, transition: 200, screen: 250 },
    easing: { standard: [0.2, 0, 0, 1], enter: [0, 0, 0.2, 1], exit: [0.4, 0, 1, 1] },
    timerUpdate: 'continuous',
    wrongAnswerHoldMs: 1200,
    reducedMotion: 'fade',
  },
  feedback: {
    sound: { set: 'pencil', volume: 0.35, onKey: false, onCorrect: true, onWrong: false, onTimeUp: true },
    haptics: { key: 'selection', correct: 'impactLight', wrong: 'none', timeUp: 'impactSoft' },
  },
  variants: {
    answerSlot: 'digitSquares',
    timerStyle: 'bar',
    keyShape: 'square',
    progressStyle: 'counter',
    heatCellShape: 'square',
    feedbackMotion: 'pencil',
    background: 'grid',
    decoration: 'none',
    opponent: ROBOT,
  },
};

const cairn: Theme = {
  id: 'cairn',
  name: 'Cairn',
  description: 'Smooth river stones and lichen: tactile, rounded, unhurried.',
  isDark: false,
  statusBarStyle: 'dark',
  colors: {
    background: '#DCDAD3',
    surface: '#EEECE7',
    raised: '#F5F3EF',
    sunken: '#D2CFC7',
    text: '#33322E',
    textMuted: '#5E5B54',
    textOnAccent: '#F5F3EF',
    accent: '#7D6A3F',
    accentSoft: '#DDD2B2',
    highlight: '#DDD2B2',
    progressFill: '#7D6A3F',
    border: '#CFCBC2',
    outline: '#C2BDB2',
    gridLine: '#CFCBC2',
    divider: '#CFCBC2',
    focusRing: '#33322E',
    status: { correct: '#4E6A49', wrong: '#8A5A64', skip: '#6E6A62', skipSoft: '#797368' },
    chart: { line: '#5A6948', bar: '#5A6948', gridLine: '#CFCBC2', axisText: '#5E5B54' },
    heat: {
      stops: ['#9CAA8C', '#869475', '#6F7E5E', '#5A6948', '#455433'],
      unreliable: {
        fill: '#FFFFFF', borderColor: '#7F7A70', borderWidth: 1, borderStyle: 'solid',
        pattern: 'hatch', patternColor: '#7F7A70', inset: false,
      },
      unseen: {
        fill: '#D2CFC7', borderColor: 'transparent', borderWidth: 0, borderStyle: 'solid',
        pattern: 'none', inset: true,
      },
      selectedRing: '#33322E',
    },
  },
  typography: {
    fonts: {
      body: 'Nunito_600SemiBold',
      bodyStrong: 'Nunito_800ExtraBold',
      display: 'Nunito_800ExtraBold',
      numeral: 'Nunito_900Black',
    },
    sizes: { caption: 12, label: 13, body: 15, title: 23, key: 27, scoreHud: 21, answerDigit: 38, problem: 56, resultPoints: 52 },
    lineHeight: { tight: 1.0, body: 1.4 },
    weights: { body: '600', strong: '800', numeral: '900' },
    letterSpacing: { body: 0, caption: 0 },
    fontVariant: TABULAR,
  },
  radii: {
    sm: 10, md: 18, lg: 22, card: 20, key: 22, heatCell: 5, pill: 999,
    // RN has no elliptical corners, so pebbles vary the four radii per key instead.
    keyCorners: [[25, 21, 23, 19], [21, 25, 19, 23], [23, 19, 25, 21], [19, 23, 21, 25]],
  },
  borderWidths: { hairline: 1, control: 0, outline: 0, focus: 2 },
  shadows: {
    raised: {
      shadowColor: '#403726', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.28, shadowRadius: 6, elevation: 3,
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.85), 0 2px 0 #C2BDB2, 0 7px 12px -6px rgba(64,55,38,0.35)',
    },
    pressed: {
      shadowColor: '#403726', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.2, shadowRadius: 2, elevation: 1,
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6), 0 1px 0 #C2BDB2',
    },
    sunken: {
      shadowColor: '#403726', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0, elevation: 0,
      boxShadow: 'inset 0 2px 4px rgba(64,55,38,0.22), inset 0 -1px 0 rgba(255,255,255,0.55)',
    },
    floating: {
      shadowColor: '#403726', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 6,
      boxShadow: 'inset 0 2px 0 rgba(255,255,255,0.8), 0 3px 0 #C6C1B6, 0 14px 22px -12px rgba(64,55,38,0.4)',
    },
  },
  spacing: SPACING,
  layout: { screenPaddingX: 16, minTapTarget: 48, keyHeight: 50, keyGap: { row: 9, column: 12 }, gridSize: 0, badgeTiltDeg: 0 },
  motion: {
    durations: { press: 120, feedback: 360, transition: 260, screen: 300 },
    easing: { standard: [0.25, 0.1, 0.25, 1], enter: [0.16, 1, 0.3, 1], exit: [0.4, 0, 1, 1] },
    timerUpdate: 'perSecond',
    wrongAnswerHoldMs: 1400,
    reducedMotion: 'fade',
  },
  feedback: {
    sound: { set: 'stone', volume: 0.4, onKey: true, onCorrect: true, onWrong: false, onTimeUp: true },
    haptics: { key: 'impactSoft', correct: 'impactSoft', wrong: 'none', timeUp: 'impactSoft' },
  },
  variants: {
    answerSlot: 'stoneSlot',
    timerStyle: 'pebbles',
    keyShape: 'pebble',
    progressStyle: 'pebblePath',
    heatCellShape: 'pebble',
    feedbackMotion: 'settle',
    background: 'plain',
    decoration: 'none',
    opponent: ROBOT,
  },
};

const lanternHour: Theme = {
  id: 'lanternHour',
  name: 'Lantern Hour',
  description: 'The dark theme: blue-grey dusk, with lantern light only where it matters.',
  isDark: true,
  statusBarStyle: 'light',
  colors: {
    background: '#262B38',
    surface: '#313849',
    raised: '#3B4357',
    sunken: '#20242F',
    text: '#E9E5DA',
    textMuted: '#A9AFBD',
    textOnAccent: '#262B38',
    accent: '#D8B57A',
    accentSoft: '#4A4434',
    highlight: '#313849',
    progressFill: '#D8B57A',
    border: '#4D556B',
    outline: '#4D556B',
    gridLine: '#3C4356',
    divider: '#3C4356',
    focusRing: '#D8B57A',
    status: { correct: '#8FC1AE', wrong: '#D9A0A0', skip: '#9AA1B2', skipSoft: '#7A8296' },
    chart: { line: '#D8B57A', bar: '#AA926A', gridLine: '#3C4356', axisText: '#A9AFBD' },
    heat: {
      // On dark, familiarity glows brighter; stops are kept dim so a strong map never glares.
      stops: ['#6A5B44', '#7E6D50', '#947F5D', '#AA926A', '#C1A577'],
      unreliable: {
        fill: '#FFFFFF', borderColor: '#7D8293', borderWidth: 1, borderStyle: 'solid',
        pattern: 'hatch', patternColor: '#7D8293', inset: false,
      },
      unseen: {
        fill: 'transparent', borderColor: '#79819C', borderWidth: 1.5, borderStyle: 'solid',
        pattern: 'none', inset: false,
      },
      selectedRing: '#E9E5DA',
    },
  },
  typography: {
    fonts: {
      body: 'Lexend_400Regular',
      bodyStrong: 'Lexend_500Medium',
      display: 'Lexend_400Regular',
      numeral: 'Lexend_400Regular',
    },
    sizes: { caption: 12, label: 13, body: 14, title: 21, key: 25, scoreHud: 26, answerDigit: 38, problem: 56, resultPoints: 40 },
    lineHeight: { tight: 1.0, body: 1.45 },
    weights: { body: '400', strong: '500', numeral: '400' },
    letterSpacing: { body: 0.1, caption: 0.2 },
    fontVariant: TABULAR,
  },
  radii: { sm: 12, md: 22, lg: 29, card: 24, key: 29, heatCell: 8.5, pill: 999, keyCorners: [[29, 29, 29, 29]] },
  borderWidths: { hairline: 1, control: 1.5, outline: 1.5, focus: 2 },
  shadows: { raised: NO_SHADOW, pressed: NO_SHADOW, sunken: NO_SHADOW, floating: NO_SHADOW },
  spacing: SPACING,
  layout: { screenPaddingX: 16, minTapTarget: 48, keyHeight: 58, keyGap: { row: 8, column: 24 }, gridSize: 0, badgeTiltDeg: 0 },
  motion: {
    durations: { press: 150, feedback: 420, transition: 400, screen: 450 },
    easing: { standard: [0.4, 0, 0.2, 1], enter: [0, 0, 0.2, 1], exit: [0.4, 0, 1, 1] },
    timerUpdate: 'continuous',
    wrongAnswerHoldMs: 1500,
    reducedMotion: 'fade',
  },
  feedback: {
    sound: { set: 'chime', volume: 0.25, onKey: false, onCorrect: true, onWrong: false, onTimeUp: true },
    haptics: { key: 'none', correct: 'selection', wrong: 'none', timeUp: 'impactSoft' },
  },
  variants: {
    answerSlot: 'pill',
    timerStyle: 'ring',
    keyShape: 'circle',
    progressStyle: 'counter',
    heatCellShape: 'circle',
    feedbackMotion: 'fade',
    background: 'plain',
    decoration: 'none',
    opponent: { name: 'Owl', icon: 'owl' },
  },
};

const sunnySquares: Theme = {
  id: 'sunnySquares',
  name: 'Sunny Squares',
  description: 'Squared paper on a bright afternoon: rounded, doodled, softly cheerful.',
  isDark: false,
  statusBarStyle: 'dark',
  colors: {
    background: '#E4EDF2',
    surface: '#FBF7EC',
    raised: '#FBF7EC',
    sunken: '#E4EDF2',
    text: '#2E3A45',
    textMuted: '#566472',
    textOnAccent: '#2E3A45',
    accent: '#E3A57A',
    accentSoft: '#F4DCC6',
    highlight: '#EAD7A4',
    progressFill: '#568DAE',
    border: '#45525E',
    outline: '#45525E',
    gridLine: '#C7D7E1',
    divider: '#C7D7E1',
    focusRing: '#2E3A45',
    status: { correct: '#4C7B52', wrong: '#A45D69', skip: '#6B7884', skipSoft: '#687985' },
    chart: { line: '#4F7C96', bar: '#4F7C96', gridLine: '#C7D7E1', axisText: '#566472' },
    heat: {
      stops: ['#97B69C', '#7EA284', '#658E6D', '#4D7B57', '#346841'],
      unreliable: {
        fill: '#FFFFFF', borderColor: '#7C8893', borderWidth: 1.5, borderStyle: 'solid',
        pattern: 'hatch', patternColor: '#7C8893', inset: false,
      },
      unseen: {
        fill: 'transparent', borderColor: '#7B8995', borderWidth: 1.5, borderStyle: 'dashed',
        pattern: 'none', inset: false,
      },
      selectedRing: '#2E3A45',
    },
  },
  typography: {
    fonts: {
      body: 'Fredoka_500Medium',
      bodyStrong: 'Fredoka_600SemiBold',
      display: 'Fredoka_600SemiBold',
      numeral: 'Fredoka_600SemiBold',
    },
    sizes: { caption: 12, label: 13, body: 15, title: 23, key: 26, scoreHud: 21, answerDigit: 44, problem: 68, resultPoints: 54 },
    lineHeight: { tight: 1.0, body: 1.4 },
    weights: { body: '500', strong: '600', numeral: '600' },
    letterSpacing: { body: 0, caption: 0 },
    fontVariant: TABULAR,
  },
  radii: { sm: 8, md: 14, lg: 18, card: 18, key: 16, heatCell: 5, pill: 999, keyCorners: [[16, 16, 16, 16]] },
  borderWidths: { hairline: 1, control: 2.5, outline: 2.5, focus: 3 },
  shadows: {
    // Flat offset "cartoon" shadow: no blur. Press moves the key down 3 px into its shadow.
    raised: {
      shadowColor: '#45525E', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 0, elevation: 0,
      boxShadow: '0 4px 0 rgba(69,82,94,0.30)',
    },
    pressed: {
      shadowColor: '#45525E', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.3, shadowRadius: 0, elevation: 0,
      boxShadow: '0 1px 0 rgba(69,82,94,0.30)',
    },
    sunken: {
      shadowColor: '#45525E', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0, elevation: 0,
      boxShadow: 'inset 0 2px 0 rgba(69,82,94,0.18)',
    },
    floating: {
      shadowColor: '#45525E', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 0, elevation: 0,
      boxShadow: '0 6px 0 rgba(69,82,94,0.30)',
    },
  },
  spacing: SPACING,
  layout: { screenPaddingX: 16, minTapTarget: 48, keyHeight: 48, keyGap: { row: 10, column: 12 }, gridSize: 14, badgeTiltDeg: 2 },
  motion: {
    durations: { press: 90, feedback: 300, transition: 220, screen: 280 },
    // Enter curve overshoots by about 5% once ("bouncy but calm"); never loop or repeat a bounce.
    easing: { standard: [0.2, 0, 0, 1], enter: [0.34, 1.3, 0.64, 1], exit: [0.4, 0, 1, 1] },
    timerUpdate: 'continuous',
    wrongAnswerHoldMs: 1300,
    reducedMotion: 'fade',
  },
  feedback: {
    sound: { set: 'pop', volume: 0.4, onKey: true, onCorrect: true, onWrong: false, onTimeUp: true },
    haptics: { key: 'selection', correct: 'impactLight', wrong: 'none', timeUp: 'impactSoft' },
  },
  variants: {
    answerSlot: 'digitSquares',
    timerStyle: 'bar',
    keyShape: 'chunkyRounded',
    progressStyle: 'starPath',
    heatCellShape: 'rounded',
    feedbackMotion: 'hop',
    background: 'wobblyGrid',
    decoration: 'doodles',
    opponent: ROBOT,
  },
};

// ------------------------------------------------------------------------------- exports

export const themes: Readonly<Record<ThemeId, Theme>> = {
  squaredPaper,
  cairn,
  lanternHour,
  sunnySquares,
};

/** Display order for the theme picker. */
export const themeOrder: readonly ThemeId[] = ['squaredPaper', 'cairn', 'lanternHour', 'sunnySquares'];

export const defaultThemeId: ThemeId = 'sunnySquares';

/** The dark theme, e.g. for following the OS appearance when the profile says "Automatic". */
export const darkThemeId: ThemeId = 'lanternHour';

export function getTheme(id: ThemeId | undefined | null): Theme {
  return (id && themes[id]) || themes[defaultThemeId];
}

/** Heat-map stop for a familiarity level 1–5 (5 = fast and reliable). */
export function heatStop(theme: Theme, level: 1 | 2 | 3 | 4 | 5): Hex {
  return theme.colors.heat.stops[(level - 1) as 0 | 1 | 2 | 3 | 4];
}

/** Corner radii for the key at `index`, cycling theme.radii.keyCorners. */
export function keyCornersAt(theme: Theme, index: number): Corners {
  const sets = theme.radii.keyCorners;
  const fallback: Corners = [theme.radii.key, theme.radii.key, theme.radii.key, theme.radii.key];
  return sets[Math.abs(index) % Math.max(sets.length, 1)] ?? fallback;
}
