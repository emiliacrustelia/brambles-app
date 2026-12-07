# Math Facts Game: project memory

A calm, fully offline phone game that helps a child memorise + − × ÷ facts for 0–12. A parent sets up a game (Sprint, Countdown or Versus against a computer opponent) behind a parental gate; the child plays on a custom keypad and sees calm, detailed results. Every attempt is stored locally and every statistic is an SQL query.

The approved plan is `docs/PLAN.md` (the source of truth; decisions S1–S20 and A1–A46 in §1.2). Find a section with `docs/PLAN-INDEX.md` (line numbers), then Read only that range. Never load PLAN.md whole.

## Stack

- React Native + Expo SDK 58, TypeScript strict, expo-router, EAS Build/Submit; development builds from day one (S1).
- Local SQLite (expo-sqlite + Drizzle, migrations bundled), Zustand, Reanimated 4, react-native-svg (§6).
- Pure-TypeScript engine with an injected clock and seeded RNG (§6.4).
- Themes: the designer's `design/themes.ts`, copied verbatim to `src/theme/themes.ts` (§9.1). **Sunny Squares is the first theme built and the default (`defaultThemeId`).** New profiles store `theme_pref = 'auto'` and `light_theme = 'sunnySquares'` (A35); until Lantern Hour ships in Increment 3, Automatic resolves to Sunny Squares.
- Error telemetry is option O1 (A45, §6.13): on-device diagnostics plus a parent-sent report. **No network, ever.**

## Repo layout

As in PLAN §6.3: `app/` (routes, thin), `src/engine/` (pure TS), `src/db/` (schema, migrations, repos, queries), `src/state/` (Zustand stores, effects), `src/platform/` (clock, AppState, haptics, keep-awake…), `src/theme/`, `src/ui/` (primitives, variants, game, charts), `src/features/`, `src/i18n/en.ts`, `scripts/` (CI checks), `test/`, `e2e/`, `modules/` (local native modules), `plugins/` (config plugins). Kit material: `docs/`, `design/`, `.claude/`.

## Commands (defined by /inc1-01-bootstrap-p0)

- `npm ci` (never plain `npm install` for restoring deps), `npx expo start --dev-client`
- `npm run typecheck` · `npm run lint` · `npm test` (engine + components) · `npm run test:sql` · `npm run ci` (everything CI runs locally)
- `npm run check:permissions` · `npm run check:deps` · `npm run check:contracts`
- Builds: `eas build --profile development|preview|production` (ask the human first; builds use the Expo account).

## Non-negotiables

1. **Offline by construction (S2, A17, A45).** No `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, remote image URIs, download APIs, remote fonts, WebView or browser modules. No `expo-updates`. Lint enforces this (§6.12).
2. **No third-party SDKs that send data**: no analytics, ads, crash reporters, notifications, tracking. Any new dependency needs human approval and an allowlist update (`npm run check:deps`).
3. **Permission allowlist (A38).** Android: `VIBRATE` plus AndroidX's `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` only (`INTERNET` and network-state only in `development`); `AD_ID` always blocked. iOS: no `NS*UsageDescription`, no `UIBackgroundModes`, no `CADisableMinimumFrameDuration`. `expo-audio` plugin flags stay `microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false`.
4. **Supply chain (A36).** Keep `.npmrc` (`ignore-scripts`, `min-release-age=7`, `allow-git=none`, `save-exact`, `engine-strict`). Exact pins, lockfile committed, `npm ci` everywhere, rebuild only named packages (`npm rebuild better-sqlite3`, CI test job only). Native packages via `npx expo install`. Urgent-patch override: `docs/DEPENDENCY-POLICY.md` only.
5. **No child data in logs or errors.** No `console.*` (use the `log()` wrapper); errors carry typed codes only, never nicknames, answers, scores or `Error.message` text (§6.13).
6. **Contracts are owned by the integration-owner agent.** The files listed in @docs/CONTRACTS.md change only through it, with a changelog entry there.
7. **Tests come with the code.** Every engine module has tests from its first commit; SQL changes have better-sqlite3 tests; timers use the fake clock.
8. **Human review** for any change to timers, pause/resume, deadlines, the session effect runner, or native modules/config plugins (PR label `human-reviewed`).
9. **Child UX (§10.2).** Calm: no red timers, no flashing, no confetti, neutral "Answer: 56". Never colour alone. Keypad, Skip and ✓ never move between themes.
10. **Engine purity.** `src/engine/**` imports nothing from React, React Native or Expo; time comes only from the injected clock; no `setInterval` in play code (A33).

## Definition of done (every step)

- Acceptance criteria of the step met; `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:sql` pass locally; CI green on the PR before merge.
- No unapproved dependency, permission or contract change; human-review label where rule 8 applies.
- `docs/PROGRESS.md` updated (status, date, commit/branch, slips, human checkpoint).
- Report back: what changed, tests added, anything deferred, the next command (see `/next`).

## Where to look in PLAN.md

- Rules and engine contract: `§2.1–§2.7`; generator `§3`; adaptive practice `§4`; NPC `§5`.
- Architecture `§6.1–§6.13` (CI and lint `§6.12`, diagnostics `§6.13`); data model and queries `§7`.
- Screens `§8.2`; theming `§9`; accessibility `§10`; compliance `§11`; power `§12`; security `§13`; tests `§14`; phases `§15`.
- Supporting papers: `docs/threat-assessment.md`, `docs/power-analysis.md`, `docs/telemetry-options.md`. Mockups: `design/ui_directions.html`.

## Delivery

Four increments (v0.1 in 7 days, then about days 8–14, 15–25, 26–40). The step order, parallel streams and human checkpoints are in `README.md`; progress lives in `docs/PROGRESS.md`. Run `/next` to see what to do now.
