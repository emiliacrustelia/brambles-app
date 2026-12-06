---
name: inc1-03c-ui-keypad-theme
description: Increment 1, days 2-3, stream C (parallel with 03a, 03b, 03d). ThemeProvider and resolver (Sunny Squares first and default), fonts, UI primitives, the keypad and every Sunny Squares variant component (bar timer stepped on transform, digit squares, chunky keys, star path, hop feedback, wobbly grid, doodles, robot badge), with component tests.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# 03c · UI: keypad and Sunny Squares variant components (Increment 1, days 2–3)

Run this as the **ui-dev** agent, or in a worktree session (`claude --worktree 03c-ui`). First run `npm ci`; work on branch `stream/03c-ui` (or the worktree's branch).

## Goal

Everything the play screen is made of, in Sunny Squares, the first and default theme: theme plumbing, primitives, the keypad, and the nine variant components, all driven by tokens from the designer's `themes.ts`, accessible, calm, and with the power rules (stepped timers on transform, no intervals) built in.

## Read first (only these ranges; `docs/PLAN-INDEX.md` has line numbers)

- PLAN §1.2 rows S6, S12, S20, A16, A31, A33, A34, A35.
- PLAN §2.1 Keypad and Feedback bullets, §3.3 (display and speech), §6.9 (animation, timer, display timers, reduce motion, key press), §8.2 Play layout, §9.1–§9.4 (tokens, themes at a glance, variant components, applying themes), §9.7, §10.1–§10.2.
- `design/themes.ts` (read the Sunny Squares block and the exports) and `design/ui_directions.html` (the Sunny Squares mockup).
- Contracts: `src/ui/variants/types.ts`, `src/theme/types.ts`, `src/platform/types.ts`; fakes in `test/fakes/`.

## Inputs and dependencies

- Contracts v1 merged. No dependency on 03a, 03b or 03d (use fakes and fixture props).

## Files to create

- `src/theme/ThemeProvider.tsx`, `useTheme.ts`, `useThemedStyles.ts` (one memoised StyleSheet per theme id), `resolveTheme.ts` implementing the C7 resolver: a fixed `ThemeId` is used as is; `'auto'` follows `useColorScheme()` (dark → `darkThemeId`, light/unknown → `light_theme`); **until the other themes ship in Increment 3, any theme that is not built resolves to Sunny Squares** (the plan's "Until Lantern Hour is built, `darkThemeId` falls back to Sunny Squares", §9.4). Keep a `BUILT_THEMES` set (today `['sunnySquares']`). The resolved theme can be frozen for a game (A35): expose a way to lock it from countdown to results.
- `src/theme/fonts.ts`: `useFonts` map registering every family `themes.ts` names, from the bundled `@expo-google-fonts/*` packages (no URLs).
- `src/theme/contrast.ts` and `theme.contrast.test.ts` (§9.7 assertions) over every theme in `themes`. `themes.ts` is the source of truth for token values; if the §9.7 table in PLAN differs from the delivered file (the designer has since changed Sunny Squares' `progressFill`), test the file and note the difference.
- `src/ui/primitives/`: Text, Button, Card, Screen, Stepper, Segmented, Toggle, Sheet (theme tokens only; one solid accent button per screen).
- `src/ui/variants/`, one folder per component with a registry typed `Record<VariantUnion, Component>` (§9.3): Sunny Squares implementations `DigitSquares` (AnswerSlot), `BarTimer` (Timer), `ChunkyRoundedKey` + `Keypad` (flat offset shadow; press moves 3 px; animated on the UI thread so a press shows in under 50 ms), `StarPath` (CountdownProgress, still exposing "Problem 8 of 20" to screen readers), `Hop` (AnswerFeedback: one 4 px hop; reduced motion → fade), `WobblyGrid` (ScreenBackground; rasterised once, never re-rendered by timer frames), `Doodles` (Decorations; never on the play area), and `RobotBadge` (OpponentBadge with the leader chevron). `HeatMapCell` entries stay placeholders until `/inc2-02-fact-maps` builds them. For variant values of other themes, register a clearly named placeholder that renders the Sunny Squares implementation, plus a test that lists the placeholders; Increment 3 replaces them all.
- `BarTimer` rules: Sprint and Versus advance in steps 4–10 times a second using `display.ts`-style scheduling (one timeout for the next step, never an interval) and animate `transform: scaleX` from the leading edge; Countdown's per-problem bar may use `withTiming` linearly on the same transform. Pause cancels the animation and clears the timeout. The bar never changes colour. Meet 3:1 for the bar on its track (`progressFill` on `sunken`) per §9.7.
- `src/ui/game/`: `ProblemLine` (tabular numerals, `problem` size, spoken text "56 divided by 8"), `Scoreboard` (running score; Versus "You 24 · Computer 21" with chevron), `FeedbackLine` ("+3", "Answer: 56 · −1", "Answer: 56 · 0"), `CountdownOverlay` (3-2-1 calm fade), `PauseOverlay` (Paused, score, Resume, End game with confirm; pause-cap message).
- `app/play/[gameId].tsx`: a **static preview** composing the play layout of §8.2 from fixture `GameView` data (day 4 wires it to the engine). Layout top to bottom: pause + timer + score; problem; answer slot; feedback line; Skip; keypad (1 2 3 / 4 5 6 / 7 8 9 / ⌫ 0 ✓). `maxFontSizeMultiplier` 1.3 on play numerals.
- Strings in `src/i18n/en.ts` (add only your keys; 03d also edits this file).

## Contracts to honour

C7 (variant props, resolver), C8 (platform adapters for haptics and reduced motion), C1 `GameView` for the preview. Never edit `src/theme/themes.ts`.

## Tests to write

- Keypad: max 3 digits, leading 0 replaced, ⌫ on empty is a no-op, ✓ disabled while empty; labels "7", "Delete", "Check answer"; Skip is separate and labelled.
- Stepped timer (A31): over a 10 s fake-timer Sprint the progress value updates 4–10 times a second; Bar animates transform, never width; pause clears the step timeout; Countdown may animate continuously.
- Display timers (A33): the m:ss readout updates once a second at the second boundary; `jest.getTimerCount()` stays ≤ 1 during play; no `setInterval` is created.
- Each variant renders for every theme in `themeOrder` without crashing (placeholders included); the resolver returns Sunny Squares for every input while only Sunny Squares is built, and a fixed built theme ignores the device scheme.
- Contrast test green for Sunny Squares (and reported for the others).
- Reduced motion swaps hop and countdown movement for a fade.

## Acceptance criteria

- `npm test`, `npm run typecheck`, `npm run lint` pass; the static play preview renders in the development build in Sunny Squares.
- No hard-coded colours, fonts or durations; no red, flashing or looping effects; every control labelled; 48 pt targets.

## Do not

- Edit `themes.ts`, contracts, `package.json` or configs; add dependencies.
- Build other themes' variants or the theme picker (Increment 3), charts or heat maps (Increment 2).
- Wire the engine or database (day 4).

## Slip rule

If days 2–3 get tight, `WobblyGrid` and `Doodles` may slip to week 2: ship `plain` background and no decorations behind the same components, and record the slip.

## Report back and update progress

Branch and head SHA, components built, tests added, contrast results per theme, placeholders list, slips, change requests. Update `docs/PROGRESS.md` step 03c (or include the row text in your report if you run as a subagent).

Notes from the user: $ARGUMENTS
