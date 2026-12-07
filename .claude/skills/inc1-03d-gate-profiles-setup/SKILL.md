---
name: inc1-03d-gate-profiles-setup
description: Increment 1, days 2-3, stream D (parallel with 03a, 03b, 03c). Parental gate with an escalating cooldown that survives restarts, step-up challenge, returnTo allowlist and deep-link lockdown, welcome, profile picker, parent dashboard, profile add/edit, game setup and saved game cards on the child home.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# 03d · Gate, profiles, setup and game cards (Increment 1, days 2–3)

Run this as the **ui-dev** agent, or in a worktree session (`claude --worktree 03d-gate`). First run `npm ci`; work on branch `stream/03d-gate` (or the worktree's branch).

## Goal

A parent can install the app, pass the gate, add a child, set up a Sprint, Countdown or Versus (Easy, Medium, Hard) game and save it as a card; the child sees the cards on their home and can start them without the gate. The gate is hardened from the start (A15, A39) and no link can reach a parent route (A40).

## Read first (only these ranges; `docs/PLAN-INDEX.md` has line numbers)

- PLAN §1.2 rows S4, S5, S8, A1, A2, A15, A22, A24, A39, A40, A42.
- PLAN §6.6 (navigation, gate guard, deep links), §8.1 (navigation map), §8.2 entries Startup, Welcome, Profile picker, Child home, Parental gate, Parent dashboard, Profile add/edit, Game setup, Parent settings.
- PLAN §14.3 Components bullets for Gate (A39), Step-up challenge, `returnTo` allowlist (A40) and Setup validation; §13.3 rows on the gate and deep links.
- Contracts: `src/db/types.ts` (repos, settings keys), `src/state/types.ts` (`AppStore`), `src/features/profiles/nickname.ts`, `docs/ROUTES.md`, `src/engine/game/types.ts` (`GameConfig`); fakes in `test/fakes/`.

## Inputs and dependencies

- Contracts v1 merged. Build against the in-memory repository fakes; 03b's real repositories replace them at merge. Use 03c's primitives if already merged, otherwise minimal local placeholders you delete at merge.

## Files to create

- `src/state/appStore.ts` implementing `AppStore`: active profile; `gateUnlockedUntil`; unlock ends on leaving `parent/*`, on AppState background, and after 5 minutes idle (A15); cooldown state loaded from and saved to settings (`gate_failures`, `gate_locked_until`) so it survives an app restart (A39). Wall-clock based; a clock set back still shows the full remaining cooldown.
- `src/features/gate/`: challenge generator (random number 1,000–9,999 for the gate, six digits for step-up), number-to-words in `src/i18n/en.ts` ("four thousand six hundred twelve"), the gate screen `app/gate.tsx` (modal; app keypad; Cancel; fresh challenge after a wrong entry; after 3 wrong entries a cooldown of 30 s, then 2 min, then 10 min from the third lockout on, with a visible countdown; a correct entry clears it), a `StepUpChallenge` component that allows exactly one action (Delete all, Restore, Delete profile, Reset, Export — its first users arrive in Increments 2 and 4), and `returnTo` validation (accept `/parent` and its children only; reject `//host`, `http…`, `/gate`, `/play/…`, `..`; fall back to `/parent`).
- `app/+native-intent.tsx`: in production rewrite every inbound path to `/`; development builds pass paths through for the dev client (A40).
- `app/parent/_layout.tsx`: the guard (redirect to the gate with `returnTo` when locked; re-check on focus and when the idle timer expires).
- `app/welcome.tsx` (three lines and "Set up (grown-up)"), `app/index.tsx` profile picker in Sunny Squares (up to 8 tiles: glyph, colour, nickname; Grown-ups button; 0 profiles → Welcome; exactly 1 profile → that child's home).
- `app/parent/index.tsx` dashboard (one row per child with New game and Edit; Add child, Settings, Lock; Progress and Data rows appear in later increments), first run going straight to "Add your first child" then setup.
- `app/parent/profiles/new.tsx` and `[profileId].tsx`: nickname (hint "Use a nickname, not a full name"; validation errors empty, too long, unusable characters, duplicate ignoring case), 8 colour swatches, 8 shape glyphs, haptics on/off. Theme row, sound switch, Reset progress and Delete profile are not shown in Increment 1 (they arrive in Increments 3 and 4).
- `app/parent/setup/[profileId].tsx`: mode segmented control (Sprint, Countdown, Versus) with one line each; Sprint length stepper 3–10 min (default 3); Countdown seconds stepper 2–20 (default 5) with "20 problems" and, when a screen reader is on, the 10 s+ hint (A24); Versus opponent Easy, Medium, Hard with the plain descriptions (Custom arrives in Increment 2); operations chips (all on, last one cannot be turned off, "Pick at least one"); summary "Right +3 · Skip 0 · Wrong −1" and the child's best for this exact setup; **Start now** (saves the card and opens play) and **Save for later**; an identical setup reuses its card. Practice focus is not shown in Increment 1: cards are saved with `focus: 'off'` because the adaptive selector ships in Increment 2 (record this in the report).
- `app/child/[profileId]/_layout.tsx` (ThemeProvider for the profile) and `index.tsx` child home: "Hi, <nickname>", Play again card for the last card played, the card list ("Sprint · 3 min · + − × ÷ · Best 50", "Best —" when never completed), Switch player (2+ profiles), Grown-ups; empty state "Ask a grown-up to set up a game".
- `app/parent/settings.tsx`: haptics per child, app version, Lock parent area.
- Strings in `src/i18n/en.ts` (add only your keys; 03c also edits this file).

## Contracts to honour

C5 repositories and settings keys, C6 `AppStore`, C10 nickname validator, C11 routes, C1 `GameConfig` and `validateConfig` signature. Change requests go to the integration owner.

## Tests to write

- Gate (fake timers): wrong entry → new challenge; 3 wrong → 30 s; next 3 → 2 min; next 3 and every later round → 10 min; escalation and end time survive a simulated restart (state read back from settings); clock set back shows the full cooldown; a correct entry clears it; unlock expires after 5 min idle and on background.
- Step-up: asks a six-digit challenge even when unlocked; passing it allows one action only.
- `returnTo`: accepts parent routes; rejects `//host`, `http://…`, `/gate`, `/play/1`, paths with `..`.
- Native intent: production rewrites any path to `/`; development passes through.
- Setup validation: every range and step; operations never empty; identical setups map to the same card (same config key).
- Profile form: each validation error; the limit of 8 hides Add child with the reason.

## Acceptance criteria

- `npm test`, `npm run typecheck`, `npm run lint` pass.
- In the development build: first run → Welcome → gate → add child → setup → card saved → child home shows it and can start it without the gate (the start can land on the static play preview until day 4).

## Do not

- Edit contracts, `package.json` or configs; add dependencies.
- Use arithmetic for the gate (A15), store the gate unlock in the database, or import gate state from anywhere but settings.
- Add links out of the child area; use `Linking` outside `app/parent/`.

## Report back and update progress

Branch and head SHA, screens built, tests added, what was checked on a device or simulator, change requests, anything deferred. Update `docs/PROGRESS.md` step 03d (or include the row text in your report if you run as a subagent).

Notes from the user: $ARGUMENTS
