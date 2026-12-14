# Math Facts Game — Product & Technical Plan

Dec 5, 2026 · @Emilia

The plan is a local-only React Native + Expo (SDK 58) app with a pure-TypeScript game engine, an SQLite log of every attempt, and a token-driven theme system with four calm themes. A solo developer needs an estimated 58 developer-days, about 12 weeks, from setup to store submission, or 13 weeks with a 10% contingency of 6 days. That includes the security hardening and power changes the client approved on 2026-12-05 (§12, §13) and the no-network error diagnostics approved on 2026-12-06 (§6.13).

## 1. Summary and decisions log

### 1.1 Summary

The app helps a child memorise the + − × ÷ facts for 0–12. A parent sets up a game in one of three modes. The child plays it on a custom keypad and sees calm, detailed results. Over time a 13 × 13 "fact map" per operation shows which facts are fast, slow, shaky or not yet tried.

| Mode | Name in app (assumed) | What the child does | Parent can change |
| --- | --- | --- | --- |
| 1 | Sprint | As many problems as possible before the clock runs out | Length 3–10 min (1-min steps, default 3), operations |
| 2 | Countdown | 20 problems, each with its own short timer | Seconds per problem 2–20 (1-s steps, default 5), operations |
| 3 | Versus | Race a computer opponent for 5 minutes (named by the theme: "Computer", or "Owl" in Lantern Hour) | Opponent difficulty (easy, medium, hard, custom), operations |

The build rests on four ideas:

- **Calm by default.** The screens are desaturated, with one accent per screen, no flashing, timers that never turn red, and a neutral "Answer: 56" after a miss. Sound is off by default.
- **Raw data, computed stats.** Every attempt is stored, and every statistic (results, history, familiarity) is an SQL query over those rows.
- **Private by construction.** There is no network code, no accounts and no third-party SDKs that send data, and every Android build except development lacks the internet permission, which CI checks against a permission allowlist (§6.12).
- **Testable core.** Game rules, the problem generator, the NPC and the familiarity rules are pure TypeScript with an injected clock and a seeded RNG, so every rule has a deterministic unit test.

### 1.2 Decisions log

"Settled" rows were decided before this plan. "Assumption" rows are decisions this plan makes; the client should confirm them (see §16.2). Rows A31–A44 come from the power review (§12) and the security review (§13). The client approved them on 2026-12-05, and the other sections reflect them. Rows A45 and A46 record the client's error-telemetry decision of 2026-12-06 (§6.13).

| ID | Decision | Type |
| --- | --- | --- |
| S1 | React Native + Expo SDK 58, TypeScript, EAS Build/Submit. Development builds from day one, because Expo Go lagged SDK 58 at launch. | Settled |
| S2 | Local-only data: no accounts, network, ads, third-party analytics or crash SDKs. | Settled |
| S3 | A parent can export a backup (JSON/CSV) and reset data. | Settled |
| S4 | Multiple child profiles per device (nickname + colour, no personal data). | Settled |
| S5 | A parental gate guards the parent area. The app targets the Apple Kids Category and Google Play Families. | Settled |
| S6 | Four themes, chosen per profile: Squared Paper, Cairn, Lantern Hour (dark) and Sunny Squares (the playful squared-paper theme). Tokens plus variant components via context. The designer's `themes.ts` (the `Theme` type and the `themes` record) is the source of truth. | Settled |
| S7 | Fact families with a, b ∈ 0–12. + and × are direct. − is (a + b) − b = a and ÷ is (a × b) ÷ b = a with b ≥ 1. Answers to − and ÷ are always 0–12. | Settled |
| S8 | The parent picks the operations (any non-empty subset; default all four). | Settled |
| S9 | A shuffle bag means no fact repeats until the pool is used up. This holds when Practice focus is Off (A25, §4). | Settled |
| S10 | The heat map is 13 × 13 (0–12 inclusive). | Settled |
| S11 | Right +3, skipped 0, wrong −1. One answer per problem; a wrong answer moves on. A visible Skip button. A timeout scores as skipped but is logged as `timed_out`. Accuracy = right / (right + wrong). Scores can be negative. | Settled |
| S12 | Custom numeric keypad, up to 3 digits, submit with ✓ only. | Settled |
| S13 | A 3-2-1 countdown before play. | Settled |
| S14 | Modes 1 and 3: a problem in progress when the clock ends is dropped and not scored. | Settled |
| S15 | Mode 1 runs 3–10 min in 1-min steps. Mode 2 runs 2–20 s in 1-s steps, always 20 problems, and shows the answer briefly on timeout. Mode 3 lasts 5 min. | Settled |
| S16 | Backgrounding the app pauses the game, with a resume screen and a cap on total pause. | Settled |
| S17 | "New record" compares within the same config key only. | Settled |
| S18 | The NPC plays a hidden stream and only its live score is shown. Each problem rolls skip first, then correct on attempted problems. Every problem consumes a time sample. Times come from a truncated log-normal, calibrated so the post-truncation mean equals the average. Custom: accuracy 0–100%, skip 0–100%, average 1–10 s, max = 4 × average. Ties show "Tie". | Settled |
| S19 | Familiarity per (profile, op, a, b) uses the last 10 attempts. Under 3 attempts = "not yet tried". Over 20% wrong, skipped or timed out = white, hatched. Otherwise the cell is shaded by median time-to-correct. Raw attempts are stored and stats come from SQLite window functions. | Settled |
| S20 | Sound off by default and gentle. Neutral wrong-answer feedback. Reduce-motion support, VoiceOver/TalkBack labels, never colour alone. | Settled |
| A1 | The modes are named Sprint, Countdown and Versus in the UI, as in the mockups. | Assumption |
| A2 | The parent saves "game cards" (a mode plus settings) for each child. The child can start any saved card, or "Play again", without the gate. Creating or changing settings needs the gate. | Assumption |
| A3 | A small, quiet running score is visible during play in every mode. Per-answer points appear in the feedback line. | Assumption |
| A4 | The game clock in modes 1 and 3 runs only while a problem is on screen; feedback pauses it. A right answer holds for 400 ms. Wrong, skipped and timed-out answers show "Answer: n" for the theme's `motion.wrongAnswerHoldMs` (1.2–1.5 s), and a tap continues after 0.5 s. Feedback length therefore never changes a score, whatever the theme. A 3-minute Sprint takes about 3.5 minutes of wall time. | Assumption |
| A5 | Response time is the time from the problem appearing to the ✓ or Skip press. For a timed-out problem it equals the limit. | Assumption |
| A6 | Pausing voids the problem on screen: it is not stored and its fact goes back into the bag (on Gentle and Strong it counts as not shown, §4.3). Resuming runs the 3-2-1 countdown, then shows a new problem. | Assumption |
| A7 | The pause cap is 10 minutes of total wall-clock pause per game. A game is "abandoned" when the cap is exceeded, when someone ends it early, or when the OS kills the app mid-game. An abandoned game has no score, no record and no place in points history, but its answered attempts still count toward familiarity. | Assumption |
| A8 | Problems dropped at the end of the clock, and voided problems, are not stored. | Assumption |
| A9 | Each game gets a fresh seeded fact bag; bags do not carry over between games. A refilled bag never starts with the fact that was just shown. | Assumption |
| A10 | NPC time bounds: min = average / 4 (easy and medium 1 s, hard 0.5 s, custom avg/4), max as specified. The log-space spread is σ = ln(max / avg) / 2.5. | Assumption |
| A11 | NPC outcomes do not depend on the fact. The NPC uses its own RNG stream, so the child's actions never change its sequence. Its name and icon come from the theme's `variants.opponent`: "Computer" with a robot in three themes, "Owl" in Lantern Hour. | Assumption |
| A12 | Custom NPC steps: accuracy and skip rate in 5% steps, average in 0.5 s steps. | Assumption |
| A13 | A new record needs a score strictly above the best completed game with the same config key. The first game for a key shows "First score for these settings"; an equal score shows "Matched your best". The config key includes the operation subset, the practice focus (A29) and a rules version. | Assumption |
| A14 | Familiarity shading has 5 bands by median time-to-correct: < 2 s, 2–3 s, 3–5 s, 5–8 s, ≥ 8 s. "Last 10" is ordered by insertion id, not wall clock. | Assumption |
| A15 | The parental gate asks the adult to type a number written in words ("four thousand six hundred twelve"), so it involves no arithmetic. Three misses start a cooldown that escalates (30 s, then 2 min, then 10 min) and survives an app restart (A39). The unlock ends on leaving the parent area, when the app goes to the background, or after 5 min idle. The app's own share sheet and document picker do not count as going to the background (on Android they are separate activities); the 5 min idle limit still applies while they are open (developer decision 2026-12-13). | Assumption |
| A16 | The child can open the theme picker. The theme is stored per profile. Besides the four themes, the picker offers "Automatic", which follows the OS appearance: Lantern Hour when it is dark, and the profile's light theme when it is light (§9.4). The light theme is Sunny Squares unless the child picks Squared Paper or Cairn for Automatic. The two defaults are the designer's `defaultThemeId` and `darkThemeId`. New profiles start on Automatic (A35). Parent screens use the current profile's theme with the `plain` background; the profile picker uses Sunny Squares. | Approved 2026-12-06 (client request) |
| A17 | No over-the-air updates (no `expo-updates`). Every Android build except development blocks the `INTERNET` and `AD_ID` permissions, and CI checks the built permissions against an allowlist (A38). | Assumption |
| A18 | Sound and haptics are per-profile switches the parent controls. Sound is off by default (settled); haptics are on by default, with no per-key haptic (A34). What plays is the theme's choice (`feedback.sound` and `feedback.haptics`): a wrong answer never makes a sound or a haptic in any theme. | Assumption |
| A19 | Portrait only. iPad is supported with a centred column (max width about 560 pt). | Assumption |
| A20 | English only in v1, with all strings externalised. | Assumption |
| A21 | The JSON backup can be restored (it replaces all data, after the validation in A41) in v1. CSV is export-only. | Assumption |
| A22 | Up to 8 profiles. Each has a nickname (1–16 characters with no control, bidirectional or zero-width characters; unique on the device ignoring case, and enforced by the schema: A42), a colour and a shape glyph, so profiles are never told apart by colour alone. | Assumption |
| A23 | `game.score` is stored as an immutable snapshot for record lookups, and tests check it against the attempt rows. Every other statistic is computed by queries. | Assumption |
| A24 | When a screen reader is running, Countdown setup suggests 10 s or more per problem. | Assumption |
| A25 | Practice focus is a per-card setting: Off, Gentle or Strong, default Gentle. Off keeps the S9 shuffle bag exactly; Gentle and Strong use the adaptive selector (§4). | Assumption |
| A26 | Struggle score S = 0.6 × E + 0.4 × T. E is a recency-weighted miss rate (λ = 0.8); T is an outlier-trimmed, typing-corrected time relative to the child's own pace per operation. Both use the fact map's last-10 rows, and an "Often wrong" cell always counts as struggling. | Assumption |
| A27 | Success = right ÷ scored problems. Gentle targets 85% (band 80–90%) and Strong 80% (75–85%). The band caps difficulty and is not a quota of misses: with no hard facts left, success may sit above it. | Assumption |
| A28 | Guardrails on Gentle and Strong: 3 warm-up facts (1 after each resume); no repeat within 5 problems; a missed fact returns 6 problems later (at most 2 retries per fact per game); 3 easiest facts after 2 misses in a row; at most 2 hard problems in any 5 (3 on Strong). | Assumption |
| A29 | Adaptive selection applies in Sprint, Countdown and Versus. The NPC stays fact-blind (A11), so its stream needs no matching. The focus level is part of the config key, and any change to selector defaults bumps `RULES_VERSION`. | Assumption |
| A30 | Each attempt also stores the time to first key, the key presses, an after-countdown flag and the pick reason: raw inputs for typing correction, outlier rules and playtest analysis. | Assumption |
| A31 | Step the Sprint and Versus clock 4–10 times a second instead of animating it continuously (§12.4), and animate transform (scaleX, rotation, strokeDashoffset), never width. Per-problem timers of 2–20 s may stay continuous. | Approved 2026-12-05 |
| A32 | Play at 60 Hz and let results, heat-map and paused screens idle at the system's low rate (§12.4). Do not set CADisableMinimumFrameDuration on iPhone; request 60 Hz during play on Android 11+. | Approved 2026-12-05 |
| A33 | Schedule JS timers for the next visible change (the next second boundary), replacing the 250 ms pebble interval and the 4 Hz m:ss readout (§12.4). | Approved 2026-12-05 |
| A34 | Drop the per-key haptic; keep correct and time-up haptics, with the lightest impact style (§12.4). The rest of A18 stands. | Approved 2026-12-05 |
| A35 | New profiles start on Automatic instead of Sunny Squares (§9.4, §12.4). Automatic follows the OS appearance: dark gives Lantern Hour, light gives the profile's light theme (Sunny Squares unless the child picked another light theme for Automatic). The resolved theme stays fixed from the 3-2-1 countdown until the results screen, so an OS change never swaps the timer mid-game. This replaces two sentences of A16. | Approved 2026-12-05 |
| A36 | Package-manager hardening (security action 1, §13.6): .npmrc with ignore-scripts, min-release-age=7, allow-git=none, save-exact; npm ci everywhere including EAS; named-package rebuild only. The dependency audit moves from P6 to P0, with osv-scanner, npm audit signatures, Socket, Renovate or Dependabot with cooldown, and SHA-pinned Actions. | Approved 2026-12-05 |
| A37 | Account and credential security plan (action 2): phishing-resistant MFA, an Expo robot token as a GitHub environment secret, EAS secret variables, Play App Signing with an offline keystore copy, managed publishing and manual App Store release, registrar lock on the policy domain. | Approved 2026-12-05 |
| A38 | Native permission allowlist (action 3): expo-audio plugin options microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false; INTERNET blocked in every profile except development; CI asserts the built artifact's permissions and Info.plist keys against an allowlist, replacing the blocklist in §6.12 and §11.5. | Approved 2026-12-05 |
| A39 | Parental gate hardening (action 6): escalating persisted cooldown (30 s, 2 min, 10 min); a fresh, longer challenge (a six-digit number in words, against four digits for the gate itself) before Delete all, Restore, Delete profile, Reset and Export; an automatic 24 h undo snapshot. This extends A15. An optional parent PIN is a separate client decision and is not part of it. | Approved 2026-12-05 |
| A40 | Deep-link lockdown (action 5): app/+native-intent.tsx rewrites every inbound path to / in production; the gate's returnTo accepts only internal parent routes. | Approved 2026-12-05 |
| A41 | Restore validation (action 7): 64 MB size cap, strict validation (safe integers, no unknown keys, string rules, referential integrity), config\_json re-validation, settings whitelist that never imports gate state, foreign-key check, pre-restore snapshot, startup safe mode, fast-check fuzzing. This extends A21. | Approved 2026-12-05 |
| A42 | Nickname uniqueness enforced in the schema: UNIQUE (nickname COLLATE NOCASE) on profile in migration 0001, with the control, bidi and zero-width character rules (action 7). This enforces A22. | Approved 2026-12-05 |
| A43 | Export hygiene (action 8): CSV formula escaping (prefix cells starting = + - @, tab, CR or LF with ') and RFC 4180 quoting; exports written to the cache directory and deleted after sharing; a consistent snapshot for the raw-DB recovery export. | Approved 2026-12-05 |
| A44 | Backup rules and release verification (actions 9 and 10): Android backup rules including only the SQLite folder with client-side encryption, WAL checkpoint on background; a release verification gate with MobSF, privacy-report diff and a zero-network run. The effort for A36–A44 is about 6 developer-days net (§13.6), and the §15 estimates include it. | Approved 2026-12-05 |
| A45 | Error telemetry for v1 is option O1 (store-native crash data plus an on-device diagnostics log and a parent-sent report; no network), as specified in §6.13. It adds 7 developer-days (§15). The app stays fully offline, and S2, A17, A38 and the permission allowlist stand unchanged. | Approved 2026-12-06 |
| A46 | Network telemetry is deferred to a later productization plan and is not built in v1. The client's answers to the decision questions are recorded as direction for that work (§16.2, question 17). No legal review now; it will be reviewed later. | Approved 2026-12-06 |

## 2. Game rules

### 2.1 Rules common to all modes

| Outcome | Trigger | Points | Stored as |
| --- | --- | --- | --- |
| Right | ✓ pressed with the correct value | +3 | `right` |
| Wrong | ✓ pressed with any other value | −1 | `wrong` |
| Skipped | Skip pressed | 0 | `skipped` |
| Timed out | Mode 2 per-problem limit reached | 0 | `timed_out` |
| Dropped | Mode 1 or 3 clock ends while a problem is on screen | not scored | not stored (A8) |
| Voided | Game paused while a problem is on screen | not scored | not stored (A6) |

- **Keypad.** Digits 0–9, ⌫ and ✓, laid out 1 2 3 / 4 5 6 / 7 8 9 / ⌫ 0 ✓. Skip is a separate, quieter button above the keypad, away from ✓. Entry holds at most 3 digits. A leading 0 is replaced by the next digit. ✓ is disabled while the entry is empty. There is no minus key, because no answer is negative.
- **One answer per problem.** After ✓ the outcome is final and the next problem follows the feedback (A4).
- **Feedback.** Right: the theme's `feedbackMotion` plays (pencil tick, stone settle, fade or hop) and "+3" shows quietly for 400 ms. Wrong: "Answer: 56" and "−1". Skipped and timed out: "Answer: 56" and "0". Both last the theme's `wrongAnswerHoldMs` (1.2–1.5 s), and after 0.5 s a tap anywhere continues. Feedback never uses red, flashing, repeated shaking or sounds on a wrong answer; the most movement any theme uses is a single 4 px nod or hop.
- **Countdown.** A 3-2-1 countdown (3 s, a calm fade per number) runs before the first problem and after every resume. It is not game time.
- **Game time.** The engine measures game time from an injected monotonic clock, and it runs only while a problem is on screen (the Answering state). Countdowns, feedback and pauses are excluded (A4).
- **Score.** Score = 3 × right − wrong. It can be negative and is shown with a true minus sign ("−2 points").
- **Accuracy.** right / (right + wrong), shown as a whole percentage, or "—" when right + wrong = 0.

### 2.2 Mode 1 — Sprint

- Duration D ∈ {3, 4, …, 10} min, default 3, chosen at setup.
- The game clock starts when the countdown ends. Problems follow one another until game time reaches D.
- At D, the problem on screen is dropped. The clock can only run out during Answering, because it rests during feedback.
- After feedback, if less than 0.5 s of game time remains, the game ends instead of flashing a problem nobody could answer.
- On screen: the theme's `<Timer>` (bar, pebbles or ring; the bar and ring advance in steps 4–10 times a second, not continuously, A31), a time readout (m:ss, updated once a second at the second boundary, A33), the running score (A3), the problem, the `<AnswerSlot>` and the `<Keypad>`.

### 2.3 Mode 2 — Countdown

- Seconds per problem L ∈ {2, 3, …, 20}, default 5. Always exactly 20 scored problems (right, wrong, skipped or timed out).
- The per-problem timer starts when the problem appears and input is enabled. If ✓ or Skip has not been pressed at L, the problem is `timed_out` (0 points), any partial entry is discarded, and "Answer: n" shows for the theme's hold time.
- There is no overall clock. The game ends after the 20th problem's feedback.
- On screen: the per-problem `<Timer>` (with `pebbles`, one stone per second), `<CountdownProgress>` ("Problem 8 of 20" as a counter, a pebble path or a star path, depending on the theme), the running score, the problem, the answer slot and the keypad.

### 2.4 Mode 3 — Versus

- Fixed 5:00 duration. The parent picks the NPC difficulty: easy, medium, hard, or custom (§5).
- The child plays exactly as in Sprint. The NPC plays its own hidden stream on the same game clock, so it pauses when the game pauses.
- On screen: "You 24 · Computer 21", with the opponent's name and icon from the theme's `<OpponentBadge>` ("Owl" in Lantern Hour). Each score cross-fades when it changes. The leader carries the accent and an "ahead" chevron, so the lead is not shown by colour alone. The timer and the child's problem complete the screen; nothing about the NPC's problems is shown.
- The NPC runs on game time, so it rests while the child sees feedback. That keeps the race fair: the NPC's 4 s average competes with the child's thinking and typing time only.
- At 5:00 both players' problems in progress are dropped. The result is "You won", "Computer won" (or "Owl won") or "Tie" on equal scores.
- The record is the child's own score under the same config key (difficulty, including custom values, operations and practice focus).

### 2.5 Pause, resume and interruptions

- **Triggers.** The app leaves the `active` AppState (background, or `inactive` for calls, Control Centre and the app switcher). The child taps pause: the ring itself in `ring`-timer themes, otherwise a 48 pt pause button in the top bar. Both are labelled "Pause" for screen readers. Android Back opens the pause screen instead of leaving.
- **On pause.** The engine freezes game time, voids the problem on screen (A6), hides it, and records the wall-clock pause start.
- **Resume screen.** Shows "Paused", the score so far, **Resume** and **End game**. Resume runs the 3-2-1 countdown, then a new problem. End game, after a confirm, marks the game abandoned (A7).
- **Pause cap.** 10 minutes of total wall-clock pause per game. Pause time uses wall-clock deltas (`Date.now()`), because the monotonic clock can stop while the device sleeps. A negative delta, from a clock change, counts as 0. If the total passes 10 min, the resume screen says "This game was paused for a long time, so it won't be scored", and the game is saved as abandoned.
- **App killed.** On the next launch, any `in_progress` game is marked abandoned. Its answered attempts are already saved, because each attempt is written as soon as it happens.
- **Screen sleep.** `expo-keep-awake` is active during countdown and play only.

### 2.6 End of game, records and config keys

The config key is a canonical string built from every setting that changes difficulty, plus a rules version, so a later scoring change never compares old and new games.

```ts
export const RULES_VERSION = 2; // 2: adaptive selector change, §4.3, §4.4, §4.7 (developer decision 2026-12-13)
const OPS_ORDER: Op[] = ['add', 'sub', 'mul', 'div'];

export function configKey(c: GameConfig): string {
  const ops = OPS_ORDER.filter(o => c.ops.includes(o)).join('+');
  switch (c.mode) {
    case 'sprint':    return `r${RULES_VERSION}|sprint|d=${c.durationSec}|f=${c.focus}|ops=${ops}`;
    case 'countdown': return `r${RULES_VERSION}|countdown|t=${c.perProblemSec}|n=20|f=${c.focus}|ops=${ops}`;
    case 'versus': {
      const npc = c.npc.preset === 'custom'
        ? `custom:acc=${c.npc.accuracyPct},skip=${c.npc.skipPct},avg=${c.npc.avgSec.toFixed(1)}`
        : c.npc.preset;
      return `r${RULES_VERSION}|versus|d=300|npc=${npc}|f=${c.focus}|ops=${ops}`;
    }
  }
}
```

When a game completes, one transaction:

1. Reads `prev_best` = the highest score among completed games with the same profile and config key (§7.3, Q5).
2. Sets `record_state`: `first` if there is no previous game, `new_record` if score > prev\_best, `matched` if equal, otherwise `none` (A13).
3. Writes `status = 'completed'`, `score`, `ended_at`, `game_ms`, `paused_ms`, and for Versus the NPC totals and result.

The results screen then shows, for example, "50 points · New record · Best was 41".

### 2.7 Play-loop state machine

```mermaid
stateDiagram-v2
    [*] --> Ready
    Ready --> Countdown: START
    Countdown --> Answering: 3 s elapsed, start game clock, draw problem
    Answering --> Feedback: SUBMIT right (+3) or wrong (−1)
    Answering --> Feedback: SKIP (0)
    Answering --> Feedback: TIMEOUT, mode 2 only (0, timed_out)
    Feedback --> Answering: feedback over and play continues, draw next problem
    Feedback --> Finished: feedback over after problem 20, mode 2
    Feedback --> Finished: feedback over with under 0.5 s left, modes 1 and 3
    Answering --> Finished: game clock reaches end, modes 1 and 3, problem dropped
    Countdown --> Paused: PAUSE
    Answering --> Paused: PAUSE, problem voided
    Feedback --> Paused: PAUSE
    Paused --> Countdown: RESUME within pause cap
    Paused --> Abandoned: END GAME or pause cap exceeded
    Finished --> [*]
    Abandoned --> [*]
```

In Versus the NPC is a parallel process on the same game clock (§5.4). It has no states of its own beyond "next event at T".

**Engine contract.** Every event carries `now` from the injected monotonic clock. Before handling any event, the engine first processes every deadline that is already due, in time order: countdown end, feedback end, Mode 2 problem deadline, game clock end and NPC events. A late timer callback therefore never extends a game. If the clock ended at T and a ✓ arrives stamped T + 5 ms, the problem has already been dropped and the ✓ is ignored.

```ts
export type EngineEvent =
  | { type: 'START'; now: number }
  | { type: 'DIGIT'; digit: Digit; now: number }
  | { type: 'BACKSPACE'; now: number }
  | { type: 'SUBMIT'; now: number }
  | { type: 'SKIP'; now: number }
  | { type: 'CONTINUE'; now: number }             // tap to end feedback early (after 0.5 s)
  | { type: 'WAKE'; now: number }                 // timer wake-up: only processes due deadlines
  | { type: 'PAUSE'; now: number; wallNow: number }
  | { type: 'RESUME'; now: number; wallNow: number }
  | { type: 'END'; now: number; wallNow: number };

export type Effect =
  | { type: 'persistAttempt'; attempt: AttemptRecord }
  | { type: 'finishGame'; summary: GameSummary }
  | { type: 'abandonGame'; reason: 'user' | 'pause_cap' }
  | { type: 'feedback'; kind: 'right' | 'wrong' | 'skipped' | 'timed_out' }  // sound/haptic hooks
  | { type: 'scheduleWake'; atNow: number };      // earliest next deadline, monotonic ms

export function step(state: GameState, ev: EngineEvent): { state: GameState; effects: Effect[] };
```

| Deadline | Applies to | Measured on | Default |
| --- | --- | --- | --- |
| Countdown end | all | monotonic, outside game time | 3 s |
| Feedback end | all | monotonic, outside game time | 400 ms right; theme `wrongAnswerHoldMs` (1.2–1.5 s) otherwise |
| Problem limit | mode 2 | monotonic from problem shown | L s |
| Game end | modes 1, 3 | game time | D (Sprint), 300 s (Versus) |
| NPC event | mode 3 | game time | sampled (§5) |
| Pause cap | all | wall clock, summed | 10 min |

## 3. Problem generator and heat-map axes

### 3.1 Facts and their axes

A fact is (op, row, col), where row and col are the heat-map coordinates. The displayed problem is derived from the fact.

| Op | Shown as | Answer range | Row (top to bottom) | Column (left to right) | Valid cells |
| --- | --- | --- | --- | --- | --- |
| + | a + b | 0–24 | a, first number | b, second number | 169 |
| − | (a + b) − b | 0–12 | b, number taken away (subtrahend) | a, the answer (difference) | 169 |
| × | a × b | 0–144 | a, first number | b, second number | 169 |
| ÷ | (a × b) ÷ b | 0–12 | b, divide by (divisor 1–12) | a, the answer (quotient) | 156; row 0 is not applicable |

With all four operations the pool holds 663 facts. Addition and multiplication are ordered, so 3 + 5 and 5 + 3 are different cells, which matches the client's "(12, 9) for +" example. Products reach 144, so the answer slot accepts 3 digits; on screen, dividends also reach 144 and minuends reach 24.

```ts
export type Op = 'add' | 'sub' | 'mul' | 'div';
export interface Fact { op: Op; row: number; col: number; left: number; right: number; answer: number }

export function makeFact(op: Op, row: number, col: number): Fact {
  switch (op) {
    case 'add': return { op, row, col, left: row, right: col, answer: row + col };
    case 'mul': return { op, row, col, left: row, right: col, answer: row * col };
    case 'sub': return { op, row, col, left: row + col, right: row, answer: col }; // row = subtrahend, col = difference
    case 'div':
      if (row === 0) throw new RangeError('divisor 0 is not a fact');
      return { op, row, col, left: row * col, right: row, answer: col };          // row = divisor, col = quotient
  }
}
export const factId = (f: Pick<Fact, 'op' | 'row' | 'col'>) => `${f.op}:${f.row}:${f.col}`;
```

### 3.2 Shuffle bag

The shuffle bag runs when Practice focus is Off. Gentle (the default) and Strong use the adaptive selector in §4, which keeps this section's pool and RNG stream but weights facts by need and allows planned repeats.

1. **Pool.** All valid facts for the operations chosen at setup: 156 to 663 facts.
2. **Shuffle.** Fisher–Yates with the game's child RNG stream.
3. **Draw.** Take the next fact. When the bag is empty, refill and reshuffle. If the first fact of the new bag equals the fact just shown, swap it with a random later position. No fact repeats until the pool is used up, and never twice in a row.
4. **Void.** A fact voided by a pause is reinserted at a random position in the remaining bag.
5. **Scope.** One bag per game (A9). A 20-problem Countdown never repeats a fact. A long Sprint of 150+ answers at 1 s each can cycle a 156-fact pool once.

**RNG.** `sfc32` (128-bit state), seeded through `splitmix32` from (game seed, stream label). The child stream (`'child'`) and the NPC stream (`'npc'`) are independent. The game seed is a random 32-bit integer from `expo-crypto`, stored on the game row so any game can be replayed in tests.

### 3.3 Display and speech

- Symbols: + (U+002B), − (U+2212), × (U+00D7), ÷ (U+00F7). The layout is `left op right = [answer slot]` with tabular figures.
- Screen readers hear words: "21 minus 9", "56 divided by 8", "7 times 8", "12 plus 9".
- Problem text is 56–68 pt (theme token) and answer digits 38–44 pt.

### 3.4 Heat-map layout per operation

- **Grid.** 13 × 13 cells, rows 0–12 from top to bottom, columns 0–12 from left to right. The axis titles come from the table in §3.1, so a reader always knows what row and column mean for that operation.
- **÷ row 0.** Drawn as one muted band labelled "÷ 0 is not used", with no cells, no touch targets and no screen-reader stops.
- **Cell detail.** Tapping a cell opens a sheet: the fact ("7 × 8 = 56"), its status in words, "Right 6 of the last 9 tries", the median time when the cell is shaded ("usually 2.4 s"), and a strip of the last 10 outcomes as icons (✓, ✕, ↷ skipped, ⏱ timed out).
- **Status rules** and the query that drives them are in §7.4. The visual styles are in §9.5.

## 4. Adaptive practice

On Gentle, the default Practice focus, each next fact is drawn by weighted sampling that favours facts the child misses or answers slowly. Expected success stays near 85% (band 80–90%), and known facts stay in rotation on a spaced-review schedule. Off keeps the uniform shuffle bag of §3.2.

### 4.1 Evidence behind the design

| Finding | Design choice |
| --- | --- |
| For gradient-descent learners on two-choice tasks, learning is fastest at about 85% training accuracy, an error rate near 15.87%. It is a model result, not a classroom trial; with heavier-tailed noise the optimum falls to 75–82% ([Wilson et al., 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6831579)). | Gentle targets 85% success and Strong 80%. No band goes below 75%. |
| Incremental rehearsal practises each unknown item among 8–9 known ones and restarts on a miss ([Tucker & Burns, 2016](https://nj.dyslexiaida.org/wp-content/uploads/sites/18/2025/10/Tucker-and-Burns-CQ_44_6.pdf)). For multiplication facts it retained more than traditional drill, at the same facts per minute ([School Psychology, 2019](https://pubmed.ncbi.nlm.nih.gov/31045406/)). | A missed fact returns a few problems later. A new fact is rehearsed twice more in its first game. |
| A 90% known ratio spends much of the time on items already learned; the number of chances to respond may matter more than the ratio ([Kupzyk et al., 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3251281/), sight words). | Known facts fill about half the slots, not 90%. The success band, not a fixed ratio, sets difficulty. |
| Spaced study beats massed study, and the best gap grows with how long the learning must last ([Cepeda et al., 2006](https://pubmed.ncbi.nlm.nih.gov/16719566/)). | Leitner-style review: a known fact's interval doubles with each familiarity level, from 1 to 16 days. |
| Grade 7 students scored 72% after interleaved practice and 38% after blocked practice on a test 2 weeks later, d = 1.05 ([Rohrer et al., 2014](https://link.springer.com/article/10.3758/s13423-014-0588-3)). | Every game mixes facts across the chosen operations and tables; nothing is drilled table by table. |

### 4.2 Struggle score per fact

Each fact gets a struggle score S from 0 (secure) to 1 (struggling): a recency-weighted miss rate blended with a pace-normalised, typing-corrected time. It comes from the same last-10 rows as the fact map (Q8), so the selector and the map never disagree about which facts are often wrong.

**Inputs.** The last 10 attempts per fact (Q9, §4.8) and the child's last 200 right answers per operation (Q10). Attempt i = 0 is the most recent.

**Miss component E.** Wrong, skipped and timed-out answers count as misses (m = 1), as on the map. A prior of α₀ = 1 pseudo-attempt at the fact's tier prior (§4.7) keeps one early miss from reading as 100%.

```latex
E = \frac{\sum_{i=0}^{n-1} \lambda^{i} m_i + \alpha_0 \, (1 - p_{\mathrm{tier}})}{\sum_{i=0}^{n-1} \lambda^{i} + \alpha_0}, \qquad \lambda = 0.8
```

With λ = 0.8, an attempt three back counts half as much as the latest one.

**Time component T.** It uses right answers only, in five steps:

1. **Valid times.** A right answer leaves the time statistics if it took under 400 ms (too fast to read and type) or was the first problem after a 3-2-1 countdown.
2. **Typing correction.** t\_adj = rt − min(rt − first\_key\_ms, c × d), where d is the number of digits in the answer: the keystrokes (remaining digits plus ✓) after the first key. c is the child's median time per keystroke, (rt − first\_key\_ms) ÷ (key\_presses − 1), over the latest 200 right answers, clamped to 150–1,000 ms; it is 350 ms until 20 such answers exist. Backspaces stay in t\_adj, because hesitation is a signal.
3. **Slow outliers.** Per child and operation, on ln t\_adj over the Q10 window, a time above median + 3 × 1.4826 × MAD is dropped, with the MAD floored at 0.1. The same cut-off applies to the fact's own times.
4. **Pace.** P\_op is the median valid t\_adj in the Q10 window. With fewer than 20 valid answers for the operation, use the child's median across all operations, then 3 s.
5. **Score.** r = (median valid t\_adj of the fact) ÷ P\_op, and T = clamp(ln r ÷ ln 3, 0, 1). T is 0 at or faster than the child's usual pace and 1 at three times slower. With fewer than 2 valid times, T = 0 and E carries the score.

**Blend.**

```latex
S = 0.6\,E + 0.4\,T, \qquad \hat{p} = 1 - E
```

p̂ is the expected chance of a right answer next time. The selector averages it to predict a game's success rate, and calls a fact **hard** when p̂ < 0.7.

**Buckets.** The map's status decides first, then S, so an "Often wrong" cell is always struggling.

| Bucket | Rule | Fact-map status |
| --- | --- | --- |
| New | n = 0 | Not tried yet |
| Learning | n = 1–2; or known with 0.25 ≤ S < 0.5 | Not tried yet, or shaded |
| Struggling | unreliable (more than 20% missed); or known with S ≥ 0.5 | Often wrong, or shaded |
| Known | known with S < 0.25 | Shaded |

The map keeps its raw-median shading (S19); the typing and pace corrections only steer selection.

### 4.3 Selection algorithm

Before each problem the selector fills forced slots first, then draws a bucket by share and a fact within it by weight. It replaces the shuffle bag on Gentle and Strong; per-level shares and bands are in §4.5.

- **Forced slots,** in priority order: warm-up, confidence run, then any due retry or new-fact rehearsal (§4.4). The queue merges a retry and a rehearsal due for the same fact.
- **Bucket shares.** The struggling and new shares are multiplied by m, the controller's hard-share factor. Learning keeps its share, and known takes the rest, never under 20%. An empty bucket's share goes to the others in proportion. Forced slots do not count against the floor, so the new bucket also waits while fewer than 20% of the last 10 problems were known facts and a known fact passes every constraint; otherwise introductions and their two forced rehearsals can crowd known facts out of a game (RULES_VERSION 2, developer decision 2026-12-13).
- **Game start.** m is set so the mix's expected success, Σ share × mean p̂ of the bucket, equals the target, clamped to 0.25–2.
- **Live controller.** After each scored problem, s = success over the last 10 scored problems, padded with target-rate results early in a game. Below the band, m ← max(0.25, 0.8m) and new facts pause. Above it, m ← min(2, 1.25m). Inside it, m moves 10% back toward its game-start value.
- **Weights within a bucket.** Struggling and learning: (0.5 + S) × (1 + min(days since last seen, 2)). Known: 0.2 + min(days since last seen ÷ I, 3), where the review interval I = 2^(level − 1) days for map level 1–5. New: equal weight across the introduction frontier (§4.7). Each earlier showing in this game halves a fact's weight, except in forced slots.
- **Constraints.** No fact repeats within 5 problems. A fact's twin (8 × 7 for 7 × 8) and inverses (56 ÷ 8, 56 ÷ 7) stay 2 problems apart, so one never gives another away. If no candidate is left, constraints relax in order: hard cap, then twins, then the repeat window, but never to an immediate repeat.
- **Pause.** A voided fact counts as not shown, and a forced slot it held stays due.

```ts
function pick(g: Sel, rng: Rng): Pick {
  const ok = (f: FactId) => g.outsideRepeatWindow(f, 5) && g.twinsApart(f, 2) && g.hardCapAllows(f);
  if (g.warmupLeft > 0)     { g.warmupLeft--;     return { fact: easiest(g, ok), reason: 'warmup' }; }
  if (g.confidenceLeft > 0) { g.confidenceLeft--; return { fact: easiest(g, ok), reason: 'confidence' }; }
  const due = g.queue.firstDue(g.seq, ok);              // retries and rehearsals; a blocked one waits
  if (due) return g.queue.take(due);
  const shares = effectiveShares(g.params, g.m, g.nonEmptyBuckets(ok));
  const bucket = rng.pickWeighted(shares);
  const fact = rng.pickWeighted(g.candidates(bucket, ok), (f) => weight(g, f, bucket));
  return { fact, reason: bucket };
}

function record(g: Sel, f: FactId, a: AttemptTiming): void {
  const wasNew = g.stats.n(f) === 0;
  g.stats.push(f, a);                                   // last-10 ring; recompute E, T, S, p̂ in O(1)
  const miss = a.outcome !== 'right';
  g.missRun = miss ? g.missRun + 1 : 0;
  if (miss && g.retriesThisGame(f) < 2) g.queue.add(f, g.seq + 6, 'retry');
  if (wasNew) { g.queue.add(f, g.seq + 6, 'rehearsal'); g.queue.add(f, g.seq + 13, 'rehearsal'); }
  if (g.missRun === 2) g.confidenceLeft = 3;
  g.m = controller(g.m, g.m0, rollingSuccess(g, 10), g.params.band);
}
```

`hardCapAllows` enforces the hard cap and, in Sprint and Versus, no two hard problems in a row. `easiest` takes the known fact with the highest p̂, then the fastest; with no known facts, the easiest learning or tier-1 fact.

**Default parameters (Gentle and Strong).** They live in one constant table, `src/engine/adaptive/params.ts`.

| Parameter | Default |
| --- | --- |
| Miss weighting λ; prior α₀ | 0.8; 1 pseudo-attempt |
| Score weights w\_E / w\_T; hard when p̂ is below | 0.6 / 0.4; 0.7 |
| Valid-time floor; slow cut-off; full slowness | 400 ms; median + 3 × MAD of ln t; 3 × own pace |
| Keystroke cost and pace before 20 answers | 350 ms; 3 s |
| Repeat window; twin and inverse gap | 5 problems; 2 problems |
| Retry; confidence run; warm-up | 6 problems after a miss, at most 2 per fact per game; 3 easiest after 2 misses in a row; 3 at start, 1 after each resume |
| New-fact rehearsal | 6 and 13 problems after its first showing |
| Controller m | 0.25–2; × 0.8 below the band, × 1.25 above, 10% drift back inside |
| Review interval by map level 1–5 | 1, 2, 4, 8, 16 days |
| Coverage floor | 2 new facts per game of 15+ problems while unseen facts remain; only real introductions count, not unseen facts shown as warm-up or confidence picks (developer decision 2026-12-13) |
| Paused introduction | While new facts are paused and no fact passes every constraint: 1 frontier fact of the chosen operation with the fewest picks so far, at most 1 in any 5 problems (developer decision 2026-12-13) |
| Known floor over forced picks | New bucket not drawn while known facts were under 20% of the last 10 problems and a known fact passes every constraint (RULES_VERSION 2, developer decision 2026-12-13) |

### 4.4 Anti-frustration guardrails

- **Warm-up.** The first 3 problems of a game are the easiest known facts, and one more follows each resume. A new profile gets tier-1 facts.
- **Retry.** A missed fact returns 6 problems later, after the child has seen "Answer: n". A fact gets at most 2 retries per game; a third miss waits for a later game.
- **Confidence run.** After 2 misses in a row, the next 3 problems are the easiest available facts. Retries and new facts wait until the run ends.
- **Hard cap.** At most 2 hard problems (p̂ < 0.7) in any 5 in a row on Gentle, 3 on Strong. Retries count. When new facts are paused and nothing else passes the cap, a paused introduction comes before the cap relaxes (Live band; developer decision 2026-12-13).
- **Live band.** The controller eases off from the first problem after rolling success drops below the band, and new facts pause until it recovers. While they are paused and no fact passes every constraint (repeat window, twins, hard cap, momentum), the selector shows one frontier fact of the chosen operation with the fewest picks so far instead of relaxing the hard cap, at most once in any 5 problems; the repeat window and twins still apply to it, and when the limit blocks it the constraints relax as before (developer decision 2026-12-13).
- **Momentum in Sprint and Versus.** Never two hard problems in a row. The pick runs when feedback starts and takes under 2 ms, so it adds no wait.
- **Difficulty only where it exists.** The band caps difficulty; it is not a quota of misses. When no hard facts are left, success may sit above the band.

### 4.5 Practice focus (parent control)

Practice focus is a per-card setting on the Game setup screen, behind the gate, with Gentle as the default. The child never sees the setting, the buckets or the scores.

| Level | Line shown to the parent | Target success (band) | Mix: struggling / learning / known / new | Hard cap | Guardrails |
| --- | --- | --- | --- | --- | --- |
| Off | "Every fact equally often" | — | Uniform shuffle bag (§3.2) | — | None |
| Gentle (default) | "More practice on tricky facts; most answers stay right" | 85% (80–90%) | 20 / 25 / 45 / 10% | 2 in 5 | All |
| Strong | "Even more tricky facts; expect more misses" | 80% (75–85%) | 30 / 25 / 35 / 10% | 3 in 5 | All |

Success means right answers ÷ scored problems, so skips and timeouts count against it.

### 4.6 Modes and records

- **All three modes** use the card's Practice focus. In Countdown, 3 of the 20 problems are warm-up, and a miss after problem 14 has no slot left for its retry.
- **Versus fairness.** The NPC stays fact-blind (A11): its hidden stream draws only outcomes and times from its own RNG stream, so there is no difficulty to match. Tying it to the child's mix would also break the rule that the child's actions never change its sequence. The opponent choice sets the challenge. Gentle can lower a practised child's score a little; a parent who wants a pure race sets the card to Off.
- **Records.** The focus level joins the config key (`f=off|gentle|strong`, §2.6), so records compare only within one level. A fixed band does not make levels comparable: a practised child might succeed 95% of the time on Off but 85% on Gentle, and score lower there. Any change to the selector defaults bumps `RULES_VERSION`, like a scoring change. Within one level a new record still means progress, because higher scores come from faster answers and fewer weak facts.

### 4.7 Cold start

- **No history.** A new profile has every fact New, a pace of 3 s and a keystroke cost of 350 ms. Its own values take over after 20 valid right answers, usually within the first game.
- **Introduction order.** New facts enter by tier, easiest first. The frontier is the unseen facts in the lowest tier that still has any, per chosen operation, interleaved across operations. The first matching tier wins:

| Tier | + facts (a + b) | × facts (a × b) | Prior p\_tier |
| --- | --- | --- | --- |
| 1 | a or b is 0 or 1 | a or b is 0 or 1 | 0.90 |
| 2 | a or b is 2 or 10; doubles | a or b is 2, 5 or 10 | 0.85 |
| 3 | Other sums up to 10 | Squares; a or b is 3 or 9 | 0.75 |
| 4 | Both 9 or less, sum 11–18 | a or b is 4 or 11 | 0.65 |
| 5 | The rest | The rest | 0.55 |

A − or ÷ fact takes its family's tier plus one, capped at 5: (a + b) − b follows a + b, and (a × b) ÷ b follows a × b.

- **First games.** Three tier-1 warm-up facts come first, then frontier facts, each rehearsed twice in the same game. A new fact therefore reaches 3 attempts, and a map colour, after one game.
- **Pace of introduction.** The band sets it. A child who answers new facts right sees m rise, and new facts reach up to about 45% of picks while little else is due, so a fluent child covers the pool nearly as fast as with the bag. A child who misses them gets them slowly.
- **Coverage floor.** While unseen facts remain, a game that reaches problem 15 with fewer than 2 new facts introduces them in its next free slots, from the chosen operation with the fewest picks so far. Only real introductions count: an unseen fact shown as a warm-up or confidence pick does not (developer decision 2026-12-13). No fact waits forever.

### 4.8 Data model and engine

- **Attempt columns** (migration 0001, §7.1): `first_key_ms` (problem shown to first key; NULL if none), `key_presses` (digits, ⌫ and ✓), `after_countdown` (1 for the first problem after a 3-2-1) and `pick` (warmup, confidence, retry, rehearsal, struggling, learning, known, new, or bag on Off). They are raw inputs; every derived value is recomputed. `game.config_json` gains `focus`.
- **Queries.** Q9 reuses Q8's `last10` window (one shared SQL builder in `db/queries/familiarity.ts`) and returns raw rows, once per chosen operation: at most 6,630 rows. Q10 returns the last 200 right answers per operation through the new `attempt_pace` index. `factStats.ts` derives n, n\_right and the median exactly as Q8 does, and a SQL test holds them equal.

```sql
-- Q9 per-fact rows, one call per chosen operation
SELECT fact_row, fact_col, id, outcome, response_ms, first_key_ms, key_presses, after_countdown, created_at
FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY fact_row, fact_col ORDER BY id DESC) AS rn
      FROM attempt WHERE profile_id = :profileId AND op = :op)
WHERE rn <= 10;

-- Q10 pace baseline, one call per chosen operation
SELECT id, fact_row, fact_col, response_ms, first_key_ms, key_presses, after_countdown
FROM attempt WHERE profile_id = :profileId AND op = :op AND outcome = 'right'
ORDER BY id DESC LIMIT 200;
```

- **Engine** (`src/engine/adaptive/`, pure TypeScript): `params.ts`, `tiers.ts`, `factStats.ts` (rows to n, n\_right and median for `classifyCell`, then E, T, S, p̂, bucket, level and last seen), `controller.ts` and `selector.ts`. The bag and the adaptive selector share one `Selector` interface (`pick`, `record`, `void`), so the reducer does not care which runs. Draws use the child RNG stream (§3.2); the NPC stream is untouched. Wall-clock time for spacing is injected once at game creation; within a game, spacing counts problems.
- **Snapshot and replay.** The session store runs Q9 and Q10 before the countdown and passes the snapshot to `createGame`. During play, `record()` updates one fact's ring and score in O(1); pace and keystroke cost stay frozen for the game. The snapshot is a pure function of the attempts stored before the game's first attempt and of `game.started_at`, so every game still replays from the database.
- **Budget.** Loading and building stats takes at most 150 ms for 663 facts on the low-end Android. A pick is O(pool size): at most 2 ms at p99 on that device, and a CI benchmark runs 10,000 picks over 663 facts in under 2 s. The pick runs when feedback starts, never on a keypress.

### 4.9 Testing

- **Unit tests** (`src/engine/adaptive`, Jest and fast-check):
  - Time pipeline: the 399 / 400 ms floor; after-countdown rows dropped; the MAD cut-off at k = 3 and its 0.1 floor; equal thinking time gives equal T for answers 7 and 144 once typing is removed; a child twice as slow everywhere gets the same T.
  - Score and buckets: λ weights and the α₀ prior at n = 1; unreliable always means struggling; n = 0 is new and n = 1–2 learning; n, n\_right and median equal Q8's on random fixtures.
  - Selector: no repeat within 5 and twins 2 apart over random seeds; 3 warm-up picks and 1 after a resume; a retry exactly 6 problems after a miss, at most 2 per fact; 3 confidence picks after 2 misses; the hard cap per level; controller steps at both band edges; the coverage floor; ÷ 0 and unchosen operations never drawn; Off reproduces the §3.2 bag sequence exactly; the same seed, snapshot and events give the same picks.
- **Simulated-learner Monte Carlo** (fixed seeds in CI, random seeds nightly, under 20 s):
  - Child model: each fact has a skill θ in log-odds, and P(right) = 1 ÷ (1 + e^−θ). A right answer takes 1.2 s × e^(−0.4θ) × log-normal noise (σ = 0.3), plus 350 ms per keystroke. θ rises 0.3 after a right answer and 0.15 after a miss (the answer is shown), and decays 5% a day toward its start while unseen.
  - Profiles: beginner (starting θ from +1.5 at tier 1 down to −1.5 at tier 5), typical (beginner + 1.5), fluent (+3 everywhere) and patchy (fluent except 15 facts at −1.5). Each plays one 3-minute Sprint a day for 60 days with all four operations, on Off, Gentle and Strong.
  - Pass criteria:
    1. **In band:** from game 5 on, mean success within 2 points of the target and at least 80% of games inside the band, for every profile that still has hard facts. The fluent profile never averages below the band.
    2. **Struggling surfaced:** the patchy profile's 15 weak facts get at least 3 times their Off share of picks over games 1–10, and reach "known" in at least 30% fewer games than on Off.
    3. **Known facts still appear:** known facts take at least 20% of the picks in every game once 30 or more exist, and every known fact is seen again within 40 days.
    4. **Coverage:** the fluent profile gets every fact to 3 attempts within 1.5 times the games Off needs; the typical profile attempts every fact within 120 days (extended run); the coverage floor holds in every game.
    5. **No spirals:** on Gentle, fewer than 1 game in 20 has 4 misses in a row, for every profile.
    6. **Learning:** after 60 days, mean skill on the 50 weakest starting facts is higher on Gentle than on Off for the beginner, typical and patchy profiles.

## 5. NPC model

### 5.1 Parameters

| Preset | Average time | Min (A10) | Max | Accuracy when attempting | Skip rate | Overall right / wrong / skipped |
| --- | --- | --- | --- | --- | --- | --- |
| Easy | 4 s | 1 s | 15 s | 75% | 20% | 60% / 20% / 20% |
| Medium | 4 s | 1 s | 15 s | 90% | 0% | 90% / 10% / 0% |
| Hard | 2 s (mean) | 0.5 s | 5 s | 99% | 0% | 99% / 1% / 0% |
| Custom | A ∈ 1–10 s, 0.5 s steps | A / 4 | 4 × A | 0–100%, 5% steps | 0–100%, 5% steps | (1 − s)·p / (1 − s)(1 − p) / s |

### 5.2 Per-problem process

For NPC problem k:

```text
t_k   ~ TruncLogNormal(μ, σ; min, max)      // always drawn, skips included
skip  ~ Bernoulli(s)
right ~ Bernoulli(p)                         // used only when not skipped
outcome = skip ? 'skipped' : right ? 'right' : 'wrong'
T_k = T_(k−1) + t_k                          // game time; scored only if T_k ≤ 300 s
```

The NPC always consumes exactly three uniforms per problem (time, skip, correct), so its stream stays aligned whatever the outcomes. Expected points per problem = 3(1 − s)p − (1 − s)(1 − p): easy 1.60, medium 2.60, hard 2.96.

### 5.3 Distribution and calibration

Let Y = ln X \~ Normal(μ, σ²), truncated to \[a, b\] where a = ln(min) and b = ln(max). With α = (a − μ)/σ and β = (b − μ)/σ, the mean after truncation is:

```latex
E[X] = e^{\mu + \sigma^2/2} \cdot \frac{\Phi(\beta - \sigma) - \Phi(\alpha - \sigma)}{\Phi(\beta) - \Phi(\alpha)}
```

**Calibration procedure** (`src/engine/npc/lognormal.ts`):

1. Validate min < avg < max. This always holds for presets and for custom values (avg/4 < avg < 4·avg).
2. Fix the spread: σ = ln(max / avg) / 2.5, so the max sits about 2.5σ above the average in log space (A10).
3. Solve m(μ) = avg for μ by bisection on \[a − 6σ, b + 6σ\]. m(μ) is continuous and strictly increasing in μ, because a truncated normal location family has a monotone likelihood ratio. Stop when |m(μ) − avg| < 1e-9 · avg, or after 100 iterations.
4. Cache (μ, σ, α, β, Φ(α), Φ(β)) for the game. This is computed once at game start and costs well under 1 ms.

**Sampling** uses the inverse CDF with one uniform: u \~ U(0, 1), p = Φ(α) + u · (Φ(β) − Φ(α)), X = exp(μ + σ · Φ⁻¹(p)). The result is clamped to \[min, max\] to absorb floating-point error. Φ uses a double-precision erfc (W. J. Cody's rational approximations). Φ⁻¹ uses Acklam's algorithm with one Halley refinement step. Both are tested against reference values to 1e-12.

**Reference values.** These come from a Python run on 2026-12-05 (200,000 samples, seed 42, plus 4,000 simulated 5-minute games). The TypeScript port must reproduce μ to ±1e-4.

| Config | min–max | σ | μ | Median e^μ | Mean (analytic) | p90 | p99 | Problems per 5 min | NPC score per 5 min, mean (p10–p90) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Easy | 1–15 s | 0.5287 | 1.2494 | 3.49 s | 4.000 s | 6.85 s | 11.40 s | 74.7 | 119 (98–141) |
| Medium | 1–15 s | 0.5287 | 1.2494 | 3.49 s | 4.000 s | 6.85 s | 11.40 s | 74.6 | 194 (173–214) |
| Hard | 0.5–5 s | 0.3665 | 0.6328 | 1.88 s | 2.000 s | 3.00 s | 4.23 s | 149.5 | 443 (424–461) |
| Custom, average A | A/4–4A | 0.5545 | ln A − 0.1537 | 0.857·A | A | — | — | — | — |

Custom bounds scale with A, so μ − ln A is the same constant for every custom average. The unit tests check this scale invariance.

### 5.4 Scheduling inside the engine

- **State.** NPC state is `{ nextAt, k, score, right, wrong, skipped }`, with `nextAt` in game-time ms.
- **Advancing.** Whenever the engine advances to game time T, it applies every NPC outcome with `nextAt ≤ min(T, 300 000)` in order, then draws the next sample.
- **Wake-ups.** The engine emits `scheduleWake` for the next NPC event, so the live score updates on time even when the child is idle.
- **Pause, feedback and end.** Game time stops during the child's feedback and during pauses, and the NPC stops with it. An NPC problem that would finish after 5:00 is dropped.
- **Storage.** NPC totals go on the game row. NPC problems are not stored.

### 5.5 Monte Carlo acceptance test

The test runs in CI (Jest, Node environment) with fixed seeds so it is deterministic. A nightly job reruns it with random seeds to catch a lucky seed.

| Check | Presets (N = 200,000 each) | Custom grid (N = 50,000 each) |
| --- | --- | --- |
| Every sample within \[min, max\] | required | required |
| Analytic mean after calibration within 1e-6 of the average | required | required |
| Sample mean within ±1% of the average (±1.5% for the grid) | required | required |
| Skip fraction within ±0.5 percentage points of s | required | required |
| Right fraction among attempted within ±0.5 percentage points of p (when s < 1) | required | required |
| Easy overall: right 60% ± 0.5 pp, wrong 20% ± 0.5 pp | required | — |
| Tail reachable: observed max ≥ 0.8 × max | required | — |
| 2,000 simulated 5-min games: mean score within ±3% of the reference (119 / 194 / 443) | required | — |

The custom grid is avg ∈ {1, 2.5, 4, 7, 10} s × accuracy ∈ {0, 50, 90, 100}% × skip ∈ {0, 20, 100}%, which is 60 configs. The whole suite should finish in under 10 s.

```ts
test.each(['easy', 'medium', 'hard'] as const)('NPC %s matches its spec', (preset) => {
  const p = npcParams({ preset });                 // avgMs, minMs, maxMs, accuracy, skipRate, mu, sigma
  const rng = sfc32FromSeed(0xc0ffee);
  const N = 200_000;
  let sum = 0, outOfRange = 0, skips = 0, attempted = 0, right = 0;
  for (let i = 0; i < N; i++) {
    const s = sampleNpcProblem(p, rng);
    if (s.timeMs < p.minMs || s.timeMs > p.maxMs) outOfRange++;
    sum += s.timeMs;
    if (s.outcome === 'skipped') skips++;
    else { attempted++; if (s.outcome === 'right') right++; }
  }
  expect(outOfRange).toBe(0);
  expect(Math.abs(sum / N - p.avgMs) / p.avgMs).toBeLessThan(0.01);
  expect(Math.abs(skips / N - p.skipRate)).toBeLessThan(0.005);
  if (attempted > 0) expect(Math.abs(right / attempted - p.accuracy)).toBeLessThan(0.005);
});
```

## 6. Architecture

### 6.1 Layers

```mermaid
flowchart LR
    subgraph UI["UI: expo-router screens"]
        Screens["Screens and feature components"]
        Variants["Theme variant components"]
    end
    subgraph State["State: Zustand"]
        App["appStore: active profile, gate, notices"]
        Session["sessionStore: live game + effect runner"]
    end
    Engine["Engine: pure TypeScript<br/>rules, generator, NPC, familiarity"]
    subgraph Data["Data"]
        Repo["Repositories + SQL queries"]
        SQLite[("expo-sqlite<br/>mathfacts.db")]
    end
    Platform["Platform adapters<br/>clock, AppState, haptics, audio, keep-awake, frame rate, share"]
    Theme["Theme context<br/>themes.ts from the designer"]
    Screens --> Session
    Screens --> App
    Screens --> Repo
    Session --> Engine
    Session --> Repo
    Session --> Platform
    Repo --> SQLite
    Screens --> Theme
    Variants --> Theme
```

The engine imports nothing from React, React Native or Expo, and a lint rule enforces this. Everything time-related is injected, so the same engine code runs in Jest with a fake clock.

### 6.2 Versions

| Component | Version to use | Status |
| --- | --- | --- |
| Expo SDK | 58 (released 2026-10-15) | Verified ([changelog](https://expo.dev/changelog/sdk-58)) |
| React Native / React | 0.88 / 19.3.0 | Verified ([SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/)) |
| Minimum OS | iOS 16.4+, Android 7+ (target SDK 36, compile SDK 37) | Verified (SDK 58 reference) |
| Toolchain | Xcode 26.4+; Node 22.13+, 24.3+ or 26+ (no odd-numbered Node) | Verified (SDK 58 reference and changelog) |
| expo-router, expo-sqlite, expo-font, expo-splash-screen, expo-status-bar, expo-haptics, expo-audio, expo-file-system, expo-sharing, expo-document-picker, expo-keep-awake, expo-crypto | SDK-58-matched; install with `npx expo install` | Matched by Expo at install |
| react-native-reanimated + react-native-worklets | 4.7.1 + 0.13.x (4.7 supports RN 0.86–0.88) | Verified ([releases](https://github.com/software-mansion/react-native-reanimated/releases)); keep the version `npx expo install` selects |
| react-native-svg | 15.16.0 | Latest on [GitHub](https://github.com/software-mansion/react-native-svg/releases); verify SDK-58 pairing |
| react-native-gesture-handler, react-native-safe-area-context, react-native-screens | SDK-matched | Verify (the SDK 58 notes ask for a safe-area-context update) |
| zustand | 5.0.16 | Verified ([releases](https://github.com/pmndrs/zustand/releases)) |
| drizzle-orm / drizzle-kit | drizzle-orm 0.45.2 or later (earlier versions have CVE-2026-39356, §13.4); drizzle-kit 0.31.x (latest 0.31.11; there is no 0.45.x line). 1.0.0-rc.6 (2026-11-20) is a release candidate with migration changes | Verify ([releases](https://orm.drizzle.team/docs/latest-releases)); pin an exact version |
| babel-plugin-inline-import | Pin an exact version (3.0.0, released 2018; Snyk rates it inactive), or replace it with a small script that generates the migration module | Required by Drizzle's Expo migrations setup (§6.7); was not listed. Verified on Snyk 2026-12-05 (§13.4) |
| @expo-google-fonts/atkinson-hyperlegible, /nunito, /lexend, /fredoka | Latest | Verify; named in the designer's `themes.ts` |
| jest-expo, jest, @testing-library/react-native | SDK-matched / latest | Verify |
| fast-check (property tests), better-sqlite3 (Node query tests) | Latest | Verify |
| Maestro CLI | 2.13.0 (27 Nov 2026) | Verified ([releases](https://github.com/mobile-dev-inc/maestro/releases)) |
| EAS CLI | Latest | Verify |

### 6.3 Project structure

```text
mathfacts/
├─ app/                               # expo-router routes: thin, compose features
│  ├─ _layout.tsx                     # providers, splash, migrations, fonts
│  ├─ +native-intent.tsx              # rewrites every inbound path to / in production (A40)
│  ├─ index.tsx                       # profile picker (redirects to /welcome on first run)
│  ├─ welcome.tsx                     # first run
│  ├─ gate.tsx                        # parental gate (modal)
│  ├─ child/[profileId]/
│  │  ├─ _layout.tsx                  # ThemeProvider for this profile
│  │  ├─ index.tsx                    # child home: game cards, play again
│  │  ├─ themes.tsx                   # theme picker
│  │  ├─ progress/index.tsx           # history
│  │  ├─ progress/facts.tsx           # fact maps (?op=add|sub|mul|div)
│  │  └─ results/[gameId].tsx
│  ├─ play/
│  │  ├─ _layout.tsx                  # full-screen stack, gestures off, keep-awake
│  │  └─ [gameId].tsx                 # countdown + play + pause overlay, one engine-driven screen
│  └─ parent/
│     ├─ _layout.tsx                  # guard: redirect to /gate unless unlocked
│     ├─ index.tsx                    # dashboard
│     ├─ setup/[profileId].tsx        # mode, settings, operations → save card / start
│     ├─ profiles/index.tsx | new.tsx | [profileId].tsx
│     ├─ settings.tsx                 # per-profile sound and haptics, about
│     ├─ data.tsx                     # export, restore, reset
│     └─ privacy.tsx                  # in-app privacy policy
├─ src/
│  ├─ engine/                         # PURE TS: no react / react-native / expo imports
│  │  ├─ rng.ts                       # splitmix32, sfc32, stream derivation
│  │  ├─ facts.ts                     # Op, Fact, makeFact, pools, axis mapping
│  │  ├─ bag.ts                       # shuffle bag (Practice focus Off); adaptive/ holds the selector (§4.8)
│  │  ├─ scoring.ts                   # points table, accuracy
│  │  ├─ config.ts                    # GameConfig, validation, configKey, RULES_VERSION
│  │  ├─ game/                        # types.ts, step.ts (reducer), deadlines.ts, display.ts (next-visible-change delays, timer steps), selectors.ts
│  │  ├─ npc/                         # normal.ts (Φ, Φ⁻¹), lognormal.ts (calibrate, sample), npc.ts
│  │  ├─ familiarity.ts               # classifyCell(), band thresholds
│  │  └─ histogram.ts                 # bin rules for the results chart
│  ├─ db/
│  │  ├─ schema.ts                    # Drizzle tables
│  │  ├─ client.ts                    # openDatabaseSync, pragmas, migrate()
│  │  ├─ migrations/                  # drizzle-kit output (SQL), bundled
│  │  ├─ queries/                     # results.ts, records.ts, history.ts, familiarity.ts (raw SQL)
│  │  ├─ repos/                       # profiles.ts, cards.ts, games.ts, attempts.ts, settings.ts
│  │  └─ backup/                      # exportJson.ts, exportCsv.ts, csvEscape.ts, restoreJson.ts, validateBackup.ts, snapshot.ts, schema-v1.ts
│  ├─ state/                          # appStore.ts, sessionStore.ts, effects.ts
│  ├─ platform/                       # clock.ts, appState.ts, haptics.ts, sound.ts, keepAwake.ts, frameRate.ts, share.ts
│  ├─ theme/
│  │  ├─ themes.ts                    # the designer's file, copied verbatim (Theme, themes, getTheme…)
│  │  ├─ ThemeProvider.tsx            # resolves profile theme_pref (incl. 'auto') to a Theme
│  │  ├─ useTheme.ts, useThemedStyles.ts
│  │  ├─ fonts.ts                     # useFonts map for the four font packages
│  │  └─ contrast.ts                  # WCAG and CIELAB helpers (used by tests)
│  ├─ ui/
│  │  ├─ primitives/                  # Text, Button, Card, Screen, Stepper, Segmented, Toggle, Sheet
│  │  ├─ variants/                    # one folder per variant component (§9.3)
│  │  ├─ game/                        # ProblemLine, Scoreboard, FeedbackLine, CountdownOverlay, PauseOverlay
│  │  └─ charts/                      # Histogram, PointsLine, OutcomeBars, HeatMap, Legend, Hatch
│  ├─ features/                       # onboarding, gate, profiles, setup, play, results, progress, data
│  ├─ i18n/en.ts                      # all strings, number words for the gate
│  └─ a11y/                           # spoken problem text, announce(), labels
├─ assets/sounds/                     # pencil, stone, chime, pop sets (short, soft, licensed)
├─ modules/frame-rate/               # small local Expo module: Android 60 Hz request during play (A32)
├─ plugins/                          # withBackupRules.ts (A44)
├─ scripts/                          # check-permissions, check-native-modules, check-lockfile (CI)
├─ e2e/                               # Maestro flows
├─ test/                              # fixtures, fake clock, SQL test harness
├─ app.config.ts  eas.json  drizzle.config.ts  metro.config.js  .npmrc
```

### 6.4 Engine: injected clock and seeded RNG

```ts
export interface Clock { now(): number }        // monotonic ms; app: performance.now(); tests: FakeClock
export interface WallClock { now(): number }    // Date.now(): only for created_at stamps and the pause cap

export class FakeClock implements Clock {
  private t = 0;
  now() { return this.t; }
  advance(ms: number) { this.t += ms; }
}
```

- **Timestamps, not ticks.** The engine stores timestamps: problem shown at, answering-segment start, accumulated game ms, paused-wall total. Elapsed time is always `clock.now()` minus a stored timestamp. No interval ever increments a counter.
- **Purity.** `step(state, event)` is pure. It returns the new state plus a list of effects (§2.7), and the session store executes them.
- **Determinism.** Given the config, seed, fact-stats snapshot (§4.8) and timestamped event list, a game replays exactly. Tests are written as scripts: `[{at: 0, START}, {at: 3000, DIGIT 5}, …]`.
- **Versioning.** `RULES_VERSION` and the app version are written to every game row.

### 6.5 State management: Zustand

Zustand 5 is the choice.

- The live game is one object updated by one reducer, which fits a single small store with `send(event)`.
- Selectors (`useSession(s => s.state.scoreYou)`) keep the keypad, timer and scoreboard re-rendering independently, which matters on low-end Android.
- The store is plain TypeScript and usable outside React. The AppState listener, timer wake-ups and effect runner call it directly.
- It has no provider, no boilerplate and a tiny footprint.
- Alternatives were weighed. Redux Toolkit adds ceremony for one reducer. XState duplicates the engine's own state machine. React Context re-renders whole trees on every keypress.

Persistent data is not mirrored into Zustand. Screens read it through repository functions in a small `useDbQuery` hook that refetches on screen focus (`useFocusEffect`). The profile list uses Drizzle's live query.

```ts
export const useSession = create<SessionStore>()((set, get) => ({
  state: null,
  begin(config: GameConfig, ids: { gameId: number; seed: number }, stats: FactStatsSnapshot) {
    set({ state: createGame(config, ids, stats, clock.now()) });
  },
  send(ev: EngineEvent) {
    const cur = get().state;
    if (!cur) return;
    const { state, effects } = step(cur, ev);
    set({ state });
    effects.forEach(runEffect);            // DB writes, sound, haptics, scheduleWake
  },
}));

// One wake-up timer; it only nudges the engine, which decides from timestamps.
let wake: ReturnType<typeof setTimeout> | undefined;
export function scheduleWake(atNow: number) {
  clearTimeout(wake);
  wake = setTimeout(() => useSession.getState().send({ type: 'WAKE', now: clock.now() }),
                    Math.max(0, atNow - clock.now()));
}
```

### 6.6 Navigation: expo-router

- File-based routes (§6.3) with typed routes on. The app uses only the built-in Stack. SDK 58 reworked expo-router's navigation core and moved some custom-navigator APIs, so custom navigators are avoided. Platforms are `ios` and `android` only, so the SDK 58 web defaults (server output) do not apply.
- **Play.** `play/[gameId]` is one screen whose content follows engine state (countdown, answering, feedback, paused). Countdown and play never navigate between each other, so a remount can never disturb timing. Swipe-back is disabled, and Android Back sends `PAUSE`.
- **Results.** The play screen `router.replace`s to `child/[profileId]/results/[gameId]`, so Back from results goes home, not into a finished game.
- **Gate.** `parent/_layout.tsx` checks `appStore.gateUnlockedUntil`. If the gate is locked, it redirects to the `gate` modal with a `returnTo` path. `returnTo` must match an allowlist of internal parent routes (`/parent` and its children); anything else falls back to `/parent` (A40). The unlock clears on leaving `parent/*`, on AppState background, or after 5 min idle (A15). A background while the app's own share sheet or document picker is open (on Android these are separate activities) does not clear it: the parent comes back to the same screen and state, unless they were away more than 5 min or did not come straight back from the sheet (developer decision 2026-12-13). The guard runs again on screen focus and when the idle timer expires, so a parent screen left open cannot stay unlocked. The cooldown state is persisted (§8.2, A39).
- **Deep links (A40).** `app/+native-intent.tsx` rewrites every inbound path to `/` in production, so a link, a QR code or another app can never open a parent or play route. Development builds pass paths through for the dev client. Maestro opens each parent route from a cold and a warm start and must land on the profile picker.

### 6.7 Persistence: expo-sqlite + Drizzle

- **Open.** At startup the app opens the database with `openDatabaseSync('mathfacts.db')` and sets `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`.
- **Schema and migrations.** The schema lives in TypeScript (`src/db/schema.ts`). drizzle-kit generates SQL migrations (`dialect: 'sqlite'`, `driver: 'expo'`), which are bundled into the app: Metro gets `sql` added to `sourceExts`, plus Drizzle's documented Babel inline-import setup. `migrate()` runs before the splash screen hides. A failure puts the app in safe mode: no profile data is loaded, and a recovery screen offers a gated export of the raw database (a consistent snapshot, A43), restoring the pre-restore snapshot, or deleting all data (A41).
- **Queries.** Simple CRUD uses Drizzle's typed query builder. The analytics queries (§7.3) are hand-written SQL run with `db.getAllAsync(sql, params)` and typed row interfaces. They use window functions, which SQLite has supported since 3.25.
- **Writes.** Each attempt is inserted the moment it is scored, through a serialized async write queue, so a crash loses at most the problem on screen. Game start inserts an `in_progress` row. Completion (record lookup and game update) runs in one `withTransactionAsync`.
- **Pinning.** Pin drizzle-orm (0.45.2 or later, for CVE-2026-39356), drizzle-kit (0.31.x) and babel-plugin-inline-import to exact versions. If the 1.0 release lands mid-project, upgrade only between phases. Fallback: the schema is small, so a 50-line runner over `PRAGMA user_version` with hand-written SQL files is an acceptable replacement.
- **OS backups.** The database file lives in the app's default documents directory, so the user's own iCloud device backup or Android Auto Backup can include it. The privacy policy says so (§11).
- **Backup rules (A44).** The Android `allowBackup` setting is explicit, and a config plugin (`plugins/withBackupRules.ts`) writes backup rules that include only the SQLite folder and require client-side encryption, so undo snapshots, exports and caches are never backed up. The app runs `PRAGMA wal_checkpoint(TRUNCATE)` when it goes to the background, so a backup holds a complete database file. The iOS file-sharing keys (`UIFileSharingEnabled`, `LSSupportsOpeningDocumentsInPlace`) stay absent.

### 6.8 Charts and heat maps: react-native-svg

The charts are hand-drawn with react-native-svg, with no chart library.

- **Few, simple charts.** The app needs a histogram, a points line with a best-so-far step, stacked outcome bars per game, and the heat map. Each is 50–200 lines of SVG code.
- **Patterns.** Hatching (wrong bars, unreliable cells) needs SVG `<Pattern>` support, and react-native-svg has it.
- **Accessibility.** RN Views and SVG elements can carry labels and stay in the accessibility tree. A Skia canvas is one opaque native view, so per-cell VoiceOver would need a parallel overlay anyway.
- **Size.** Skia (and Victory Native XL, which depends on it) adds several MB of native code and a second rendering system for no visible gain at this scale.

**Heat map rendering.** The 13 × 13 grid is a View grid of memoised `<HeatMapCell>` Pressables, not one SVG. Each cell draws its theme shape (`heatCellShape`: square, pebble, circle or rounded) with View styles. The hatch for unreliable cells is a small shared SVG pattern. The dashed or inset style for "not yet tried" comes from the theme's `heat.unseen` token (dashed borders, or an inset `boxShadow` in Cairn). 169 light cells render in well under one frame budget on mid-range devices; the budget is checked in Phase 4.

**Chart accessibility.** Every chart has an `accessibilityLabel` summary ("Points per game, last 10 Sprints, from 31 to 50, best 50 today") and a "Show as table" toggle.

### 6.9 Animation: Reanimated 4

- Durations, easing curves (`Easing.bezier(...theme.motion.easing.enter)`) and the reduced-motion fallback come from `theme.motion`. Nothing loops. Sunny Squares' enter curve overshoots about 5% once, and nothing bounces twice.
- **Timer.** Sprint and Versus use a stepped timer in every theme (A31). The progress shared value is set to the engine's remaining fraction 4–10 times a second (default 5, one constant), each step from a timeout set for the next step boundary, not an interval. A bar over a 300 s Sprint moves under 1 px a second, so this is enough. Bars animate `transform: scaleX` from their leading edge; the ring animates rotation or the SVG `strokeDashoffset` through animated props; no timer animates `width`, so every update is a UI-thread property change and not a layout commit. Countdown's per-problem timer (2–20 s) may stay continuous: `withTiming(0, { duration: remainingMs, easing: Easing.linear })` on the same transform properties. Pause calls `cancelAnimation` and clears the step timeout, and resume restarts from the engine's remaining time, so the display can never drift from the engine. Pebbles step when a stone changes (once a second in Countdown), from a timeout set for that moment; the designer's `motion.timerUpdate` token therefore matters only for Countdown's timer.
- **Display timers (A33).** The m:ss readout, the pebble steps and the timer steps are scheduled with one `setTimeout` for the next visible change, computed from the engine's remaining time by `engine/game/display.ts`. The play screen has no fixed-interval timer; a late timeout just shows the current value.
- **Refresh rate (A32).** Play runs at 60 Hz. On Android 11+ the play layout requests it through the local `modules/frame-rate` module (`Window.setFrameRate()` or `preferredDisplayModeId`) when the countdown starts, and releases the request on pause and on results, so results, heat-map and paused screens fall to the system's idle rate. On iPhone the app does not set `CADisableMinimumFrameDuration`, so third-party animation is not driven above 60 Hz (to verify in Xcode, §12.6). The module does nothing on iOS.
- **Reduce motion.** `useReducedMotion()` combined with `AccessibilityInfo.isReduceMotionEnabled()` swaps every movement for `theme.motion.reducedMotion`: a cross-fade, or no animation.
- Keypad presses use the theme's `durations.press` and the `pressed` shadow, and are animated on the UI thread so a press shows in under 50 ms.

### 6.10 Haptics and sound

- **Haptics.** `expo-haptics` plays the theme's `HapticHint` for two events, correct and time-up, at the lightest impact style: `impactLight` → `impactAsync(Light)`, `impactSoft` → `impactAsync(Soft)`, and a `selection` hint → `Light`. There is no per-key haptic, whatever the theme asks for (A34). A wrong answer is `none` in every theme. The profile's `haptics_on` switch gates all of them.
- **Sound.** `expo-audio` preloads only the active theme's sound set (pencil, stone, chime or pop), at most three short clips: key, correct, time-up. Volume = `theme.feedback.sound.volume` × the profile's `sound_on`, which defaults off. The audio session is ambient: it mixes with other audio and respects the iOS silent switch. No sound plays for wrong answers or for NPC events.
- **Audio plugin options (A38).** The `expo-audio` config plugin is set to `microphonePermission: false`, `recordAudioAndroid: false` and `enableBackgroundPlayback: false`, so the app adds no microphone permission, media-playback service or iOS `audio` background mode. The permission allowlist check (§6.12) fails the build if any of them returns.
- **Assets.** Sounds are commissioned or CC0, kept soft (no sharp transients) and loudness-normalised. They total under 300 KB.

### 6.11 AppState and timers

```ts
useEffect(() => {
  const sub = AppState.addEventListener('change', (next) => {
    const s = useSession.getState();
    if (next !== 'active') s.send({ type: 'PAUSE', now: clock.now(), wallNow: Date.now() });
    // On 'active' nothing auto-resumes: the paused overlay is already showing; the child taps Resume.
  });
  return () => sub.remove();
}, []);
```

- **Pausing.** `inactive` (iOS calls, Control Centre, app switcher) and `background` both pause. A double pause is a no-op.
- **Resuming.** `RESUME` checks the pause cap from wall-clock deltas (§2.5).
- **Wake-ups.** One engine wake-up timer (§6.5). Display updates (readout, pebbles, timer steps) use timeouts for the next visible change (§6.9, A33), never a fixed interval. The engine never trusts a timer's lateness, only timestamps.
- **Keep-awake.** On in the play layout only; released on results and pause.
- **Startup sweep.** At launch, any game still `in_progress` is set to `abandoned`.

### 6.12 Build, release and CI

- **EAS profiles.** `development` (dev client, internal), `preview` (internal distribution for testers) and `production` (store). Use EAS Submit for TestFlight and the Play testing tracks.
- **`app.config.ts`:**
  - `orientation: 'portrait'`, `ios.supportsTablet: true`, and `ITSAppUsesNonExemptEncryption: false`.
  - `android.blockedPermissions`: `com.google.android.gms.permission.AD_ID` always, plus `android.permission.INTERNET`, `ACCESS_NETWORK_STATE` and `ACCESS_WIFI_STATE` in every profile except `development` (`EAS_BUILD_PROFILE !== 'development'`), so the `preview` and `e2e` builds match what ships (A38). Development builds need the network for Metro.
  - `android.allowBackup` is set explicitly and `addGeneratedScheme` is `isDev`. There is no `updates` or `runtimeVersion` key (A17).
  - `plugins`: `['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }]` (A38), `withBackupRules` (§6.7, A44) and the local `frame-rate` module (§6.9).
  - `ios.privacyManifests`: `NSPrivacyTracking: false`, no collected data types, and the required-reason API entries the app and its modules use (for example UserDefaults, system boot time for the monotonic clock, file timestamps). Check the merged manifest in the built `.ipa`.
- **CI** (GitHub Actions on every push): `tsc --noEmit`, ESLint, Jest (engine, SQL and component tests, and the theme contrast test) and the checks below. Actions are pinned to commit SHAs with `permissions: contents: read`, there is no `pull_request_target`, and EAS builds run only from protected tags or manually (A36).
- **Package manager (A36).** `.npmrc` sets `ignore-scripts=true`, `min-release-age=7`, `allow-git=none` and `save-exact=true`. `npm ci` is used everywhere, including EAS. Only named packages are rebuilt (`npm rebuild better-sqlite3`, in the test job only). The lockfile is committed and linted: registry URLs only, `sha512` on every entry.
- **Dependency audit, from P0 (A36).** On every PR and nightly: `osv-scanner` (fail on High or Critical in runtime dependencies), `npm audit --omit=dev --audit-level=high`, `npm audit signatures`, Socket on every lockfile change, and Renovate or Dependabot with a cooldown that also covers `github-actions`. A direct-dependency and native-module allowlist fails the build on anything new.
- **Permission allowlist (A38).** After `npx expo prebuild --clean`, and again on the built AAB and IPA, `scripts/check-permissions` asserts the following. Android: permissions equal `VIBRATE` plus AndroidX's `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (and `INTERNET` and the network-state permissions only in `development`); not debuggable; no cleartext traffic; only the launcher activity exported. iOS: no `NS*UsageDescription` key, no `UIBackgroundModes`, no `CADisableMinimumFrameDuration`, no `NSAllowsArbitraryLoads`, no file-sharing keys, and entitlements free of iCloud, app groups, push and associated domains. The check replaces the earlier blocklist (§11.5) and is itself tested with fixture manifests (§14.3).
- **Release verification (A44).** Each release candidate also gets MobSF on the AAB and IPA, the Xcode App Privacy Report diffed against a committed golden file, the SDK and binary scan, and a zero-network run (§13.8).
- **Lint rules:**
  - `no-restricted-imports`: `src/engine/**` may not import `react`, `react-native` or `expo-*`.
  - `no-restricted-globals` / `no-restricted-syntax`: no `fetch`, `XMLHttpRequest` or `WebSocket` anywhere in `src/` or `app/`.
  - Network sinks (A36): the same ban widened to image `uri` sources, `expo-file-system` download APIs, `useFonts` URLs, `Asset.fromURI` and `EventSource`; no WebView or browser modules; `Linking` only under `app/parent/`; `no-console` with a `log()` wrapper.
  - `no-restricted-globals`: no `setInterval` in `src/ui/game` or `src/features/play` (A33).

### 6.13 Error diagnostics (no network)

v1 records its own errors on the device, lets a parent send a scrubbed report, and reads crash data from the store consoles; it sends nothing over the network, so S2, A17 and A38 stand (A45, A46). This is option O1 of [Error Telemetry — Options for Review](https://claude.ai/artifact/TaFxAXqjB9FNRSzq5HuJmX), condensed. It adds 7 developer-days (§15).

**Error taxonomy.** Errors the app's own code raises are typed constants, so the code is the main fingerprint and no message text is kept.

| Class | Examples | Captured by | Codes (examples) |
| --- | --- | --- | --- |
| I/O | database open or migration fails; attempt insert hits a full disk; game-completion transaction rolls back; integrity or foreign-key check fails; export or restore file unreadable; asset fails to load | Repository and file adapters rethrow typed errors; MetricKit for iOS disk-write exceptions | `DB_OPEN_FAILED`, `DB_MIGRATION_FAILED`, `DB_WRITE_FULL`, `DB_TX_ROLLBACK`, `DB_INTEGRITY`, `EXPORT_WRITE_FAILED`, `RESTORE_READ_FAILED` |
| Permission | a lapsed Android URI grant on a restore file; any runtime-permission request (the app makes none); installed permissions or Info.plist keys differ from the A38 allowlist | File adapters; one wrapper as the only route to permission APIs; a startup drift check in the native module; `REASON_PERMISSION_CHANGE` exits | `PERM_URI_REVOKED`, `PERM_UNEXPECTED_REQUEST`, `PERM_DRIFT`, `PERM_KILLED` |
| Uncaught JS exceptions and unhandled promise rejections | a throw in a keypad handler, the wake-up timer or the session effect runner; an engine invariant; a screen effect awaiting a query with no `catch` | `ErrorUtils.setGlobalHandler`, chained to React Native's handler with `isFatal` kept; Hermes rejection tracking | `JS_UNCAUGHT`, `JS_UNHANDLED_REJECTION` |
| React render errors | a heat-map cell receives `NaN`; a theme lacks a variant token; a malformed results row | A root error boundary and an `ErrorBoundary` export on each expo-router route | `RENDER_ERROR` + route |
| Native crashes, ANRs, hangs | a crash in Reanimated, worklets or SQLite; a memory kill on a 2–3 GB Android; a blocked main thread; an iOS hang or launch watchdog | On the next launch: MetricKit (iOS), ApplicationExitInfo (Android 11+), a clean-exit marker (all versions) | `NATIVE_CRASH`, `ANR`, `IOS_HANG`, `LOW_MEMORY_KILL`, `UNCLEAN_EXIT` |
| Dev errors in production | `__DEV__` is true; the E2E flag or 10× time scale is on; a dev-client module is present; the Android build is debuggable; the iOS build carries `embedded.mobileprovision`; bundle ID, git SHA or build number disagree with the native build; `expo-updates` is present; an `invariant()` fails | A startup self-check, plus a production `invariant()` that records instead of throwing | `DEV_FLAG_IN_PROD`, `E2E_FLAG_IN_PROD`, `DEV_CLIENT_IN_PROD`, `DEBUGGABLE_IN_PROD`, `PROVENANCE_MISMATCH`, `ASSERTION_FAILED` |

Expected user-input failures, such as a restore file that fails validation or a cancelled share sheet, are logged as warnings with a reason code.

**Capture points.** Every handler runs inside try/catch, so diagnostics never throw or block play.

- The global handler records first, then calls the previous handler, so a fatal error still ends the app the way React Native intends.
- Promise rejections: the Hermes rejection-tracking hook (exact hook to confirm in a spike).
- Error boundaries: one at the root and one per route; `componentDidCatch` supplies the component stack.
- Typed errors from the repository, file and permission adapters (§6.7).
- A startup self-check for the dev-in-production conditions above.
- The native module's next-launch reads (below).

**Local diagnostics log.** Events go through a scrubber into a separate SQLite file, `diagnostics.db`, so a corrupt or full `mathfacts.db` can still be reported.

- Location and lifetime: the cache directory; excluded from OS backups (A44); emptied by "Clear diagnostics" and by Delete all.
- Caps: 200 events or 256 KB. Events with the same fingerprint merge into one row with a count and first and last seen. Rows older than 30 days are removed. If even this write fails (disk full), the event stays in memory for the session and a `dropped` counter goes up.
- Allowlist: the scrubber builds each event from a fixed schema, and a field outside it cannot be stored. The fields are schema version, time (UTC, truncated to the minute), build environment, app version, build number, git SHA, EAS build ID, platform and OS major.minor, device class (form factor and RAM bucket, no model name), kind, code and severity, a 16-hex fingerprint, up to 20 stack frames (bundle-relative file names), route template with parameters stripped, enum and bucket context, and counters.
- Never stored: child data of any kind (nicknames, profile or card IDs, answers, scores, timings, settings, theme choices); free text, including `Error.message` (typed errors keep only their `code`); file paths, URIs and export or backup file names; identifiers of any kind (IDFA, IDFV, Android ID, AAID, serial numbers, device name, MAC address, any install ID); locale, time zone and precise play times.
- Fingerprint: typed errors hash kind, code and a constant site string; untyped JS errors hash kind, error class and the top 5 frames.

**Native module.** A small local Expo module in `modules/` (Swift and Kotlin, created with `npx create-expo-module@latest --local`) reads platform diagnostics on the next launch, after the first render, inside try/catch and behind a feature flag.

- iOS: MetricKit diagnostic payloads (crashes, hangs, CPU exceptions, disk-write exceptions, launch diagnostics).
- Android 11 and later: `ApplicationExitInfo` (crash, native crash, ANR, low memory, permission-change exits, with native tombstone traces from API 31). Older Android keeps only the clean-exit marker.
- All platforms: the clean-exit marker, installed permissions against the allowlist embedded at build time (A38), and build provenance.
- MetricKit crash diagnostics can arrive even when the user's sharing settings are off, and Apple advises treating them as potentially personal. That is fine on the device; they are never uploaded.

**Store consoles.** The Xcode Organizer and App Store Connect show crash reports from App Store customers who share diagnostics with developers; TestFlight testers share them automatically. Play Console Android vitals uses data only from users who agreed to share it; its core vitals are the user-perceived crash and ANR rates, with bad-behaviour thresholds of 1.09% and 0.47%. Keep the iOS dSYMs of every build, upload R8 mapping files and native debug symbols to Play Console, and keep each EAS build's Hermes source map as a build artifact keyed by EAS build ID, because JS frames in store crash reports are not symbolicated.

**Parent Diagnostics screen** (`/parent/diagnostics`, in the gated parent area; A15, A39):

- A status line, for example "3 problems recorded since 1 December".
- View details: each event in plain words, with its exact payload.
- Send a report: writes the scrubbed events as a JSON file to the cache directory and opens the share sheet to the parent's mail app and the support address. The file is deleted after sharing (A43). The parent sees exactly what is sent, and sends it by choice each time.
- Clear diagnostics.

**Did a dev error sneak into production?** O1 answers in two places and has no real-time alarm.

| When | What answers it |
| --- | --- |
| Before release | The CI release gate: `__DEV__` and the E2E flag off in production builds, no dev-client or dev-menu module, no `expo-updates`, not debuggable, the permission allowlist (A38) on the built AAB and IPA, and build provenance (bundle ID, git SHA, build number and EAS build ID agree); the A44 verification run; TestFlight crash reports |
| In production | Organizer crashes per build; Android vitals crash and ANR rates per release against the thresholds above; a weekly look at both; the runtime detectors record locally and reach the developer only in a parent-sent report |

**Limits of O1.** The developer sees non-crash errors only when a parent sends a report. Store data covers only users who share diagnostics, and arrives with a delay. JS frames in store crash reports are not symbolicated.

**Effort and operations.** 7 developer-days: shared pipeline 4.5, native module 2, symbol upload and a triage runbook 0.5 (phase split in §15). Running cost $0, no infrastructure.

**Changes elsewhere in this plan.** The diagnostics module joins the native-module allowlist (§11.5, §13.8); backup rules exclude `diagnostics.db` (A44); the report follows the A43 cache-and-delete rule; the privacy policy gains one sentence on the optional report (§11.4); T11 and T12 (§13.3) are now enforced by the scrubber and its property test. If the app reads free disk space to classify disk-full errors, the privacy manifest declares the disk-space required-reason API category.

| New threat | Mitigation |
| --- | --- |
| A scrubber bug puts child data in a report | Allowlist schema; a property test with marker nicknames; the parent's preview before sending |
| A child sends a report | The screen is behind the parental gate (A15, A39) |
| The native module crashes at launch | Reads run after the first render, inside try/catch, behind a feature flag |

**Open items (unverified).**

- Whether a parent-sent report keeps the App Store label "Data Not Collected" and the Play Data safety answer "no data collected". This rests on interpretations of Apple's optional-disclosure test (infrequent, optional, provided by the user with the sender visible, chosen each time) and of Google's sharing rules. The client chose no legal review now (A46), so it stays open until that review; it needs an answer before the App Privacy and Data safety forms are filled in (P6, P8).
- The COPPA conclusion that a report from the parent's own mail app needs no consent (counsel to confirm, deferred with the same review).
- The Hermes promise-rejection hook and React Native's release-build behaviour (spike in P2).
- The EAS environment variable names for the git SHA and build ID, and extracting Hermes source maps from EAS without a vendor plugin (spike).
- That App Store and TestFlight builds never contain `embedded.mobileprovision`.
- The disk-space required-reason code, and that MetricKit and `ApplicationExitInfo` need no required-reason entry.
- Whether TestFlight and Play internal-testing crash data needs any store disclosure.

## 7. Data model

### 7.1 Tables

All times are integers. `*_at` fields are wall-clock epoch ms. `*_ms` durations come from the monotonic clock.

```sql
CREATE TABLE profile (
  id            INTEGER PRIMARY KEY,
  nickname      TEXT    NOT NULL CHECK (length(nickname) BETWEEN 1 AND 16),
  colour        TEXT    NOT NULL,                 -- palette key, e.g. 'slate'
  glyph         TEXT    NOT NULL,                 -- shape key, e.g. 'circle', 'triangle'
  theme_pref    TEXT    NOT NULL DEFAULT 'auto'
                CHECK (theme_pref IN ('squaredPaper','cairn','lanternHour','sunnySquares','auto')),
  light_theme   TEXT    NOT NULL DEFAULT 'sunnySquares',   -- the light theme Automatic uses (A35)
                CHECK (light_theme IN ('squaredPaper','cairn','sunnySquares')),
  sound_on      INTEGER NOT NULL DEFAULT 0 CHECK (sound_on IN (0,1)),
  haptics_on    INTEGER NOT NULL DEFAULT 1 CHECK (haptics_on IN (0,1)),
  sort_order    INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  UNIQUE (nickname COLLATE NOCASE)                 -- A42; control, bidi and zero-width characters are rejected by the shared nickname validator
);

CREATE TABLE game_card (                          -- parent-saved setups the child can replay (A2)
  id             INTEGER PRIMARY KEY,
  profile_id     INTEGER NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  mode           TEXT    NOT NULL CHECK (mode IN ('sprint','countdown','versus')),
  config_json    TEXT    NOT NULL,                -- validated GameConfig
  config_key     TEXT    NOT NULL,
  created_at     INTEGER NOT NULL,
  last_played_at INTEGER,
  UNIQUE (profile_id, config_key)
);

CREATE TABLE game (
  id             INTEGER PRIMARY KEY,
  profile_id     INTEGER NOT NULL REFERENCES profile(id) ON DELETE CASCADE,
  card_id        INTEGER REFERENCES game_card(id) ON DELETE SET NULL,
  mode           TEXT    NOT NULL CHECK (mode IN ('sprint','countdown','versus')),
  config_json    TEXT    NOT NULL,                -- full config incl. NPC parameters
  config_key     TEXT    NOT NULL,
  seed           INTEGER NOT NULL,
  rules_version  INTEGER NOT NULL,
  app_version    TEXT    NOT NULL,
  theme_id       TEXT    NOT NULL,                -- theme in use (for playtest analysis only)
  status         TEXT    NOT NULL CHECK (status IN ('in_progress','completed','abandoned')),
  abandon_reason TEXT    CHECK (abandon_reason IN ('user','pause_cap','killed')),
  started_at     INTEGER NOT NULL,
  ended_at       INTEGER,
  game_ms        INTEGER,                         -- game time used (answering only)
  paused_ms      INTEGER NOT NULL DEFAULT 0,      -- wall-clock pause total
  score          INTEGER,                         -- snapshot when completed (A23)
  prev_best      INTEGER,                         -- best for config_key before this game
  record_state   TEXT    CHECK (record_state IN ('first','new_record','matched','none')),
  npc_score      INTEGER,                         -- versus only
  npc_right      INTEGER,
  npc_wrong      INTEGER,
  npc_skipped    INTEGER,
  versus_result  TEXT    CHECK (versus_result IN ('win','loss','tie'))
);

CREATE TABLE attempt (
  id             INTEGER PRIMARY KEY,             -- insertion order = recency for familiarity
  game_id        INTEGER NOT NULL REFERENCES game(id) ON DELETE CASCADE,
  profile_id     INTEGER NOT NULL REFERENCES profile(id) ON DELETE CASCADE,  -- denormalised for indexes
  seq            INTEGER NOT NULL,                -- 1-based within the game
  op             TEXT    NOT NULL CHECK (op IN ('add','sub','mul','div')),
  fact_row       INTEGER NOT NULL CHECK (fact_row BETWEEN 0 AND 12),
  fact_col       INTEGER NOT NULL CHECK (fact_col BETWEEN 0 AND 12),
  left_operand   INTEGER NOT NULL,
  right_operand  INTEGER NOT NULL,
  correct_answer INTEGER NOT NULL,
  given_answer   INTEGER,                         -- NULL when skipped or timed out
  outcome        TEXT    NOT NULL CHECK (outcome IN ('right','wrong','skipped','timed_out')),
  points         INTEGER NOT NULL CHECK (points IN (3,0,-1)),
  shown_at_ms    INTEGER NOT NULL,                -- game time when shown
  response_ms    INTEGER NOT NULL CHECK (response_ms >= 0),
  first_key_ms   INTEGER,                         -- shown → first key press; NULL if none (§4.2)
  key_presses    INTEGER NOT NULL DEFAULT 0,      -- digits, ⌫ and ✓
  after_countdown INTEGER NOT NULL DEFAULT 0 CHECK (after_countdown IN (0,1)),  -- first problem after a 3-2-1
  pick           TEXT    CHECK (pick IN ('bag','warmup','confidence','retry','rehearsal','struggling','learning','known','new')),  -- §4.3
  created_at     INTEGER NOT NULL,
  UNIQUE (game_id, seq),
  CHECK (op <> 'div' OR fact_row >= 1)
);

CREATE TABLE app_setting (                        -- onboarding_done, last_profile_id, gate_failures, gate_locked_until (A39), restore_in_progress (A41)
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL                             -- JSON
);
```

### 7.2 Keys and indexes

| Index | Columns | Serves |
| --- | --- | --- |
| `attempt_familiarity` | attempt(profile\_id, op, fact\_row, fact\_col, id DESC) | Fact map (Q8): last 10 per cell |
| `attempt_pace` | attempt(profile\_id, op, outcome, id DESC) | Pace baselines (Q10, §4.8) |
| `attempt (game_id, seq)` unique | attempt(game\_id, seq) | Results screen (Q1–Q4) |
| `game_records` | game(profile\_id, config\_key, status, score) | Record lookup (Q5) |
| `game_history` | game(profile\_id, mode, status, started\_at) | History series (Q6) |
| `game_card_recent` | game\_card(profile\_id, last\_played\_at DESC) | Child home cards |

Foreign keys to `profile` and `game` cascade on delete, so deleting a profile removes all of its cards, games and attempts in one statement. `game.card_id` is set to NULL when a card is removed, so history survives. Expected size for a heavy user (3 games a day, 60 attempts each) is about 65,000 attempt rows a year, roughly 7 MB. No retention limit is needed; the parent can reset at any time.

### 7.3 Key queries

**Q1 Results summary**

```sql
SELECT outcome, COUNT(*) AS n, SUM(points) AS pts
FROM attempt WHERE game_id = :gameId GROUP BY outcome;
```

**Q2 Time-per-problem distribution.** Bin width and last bin come from `engine/histogram.ts`: modes 1 and 3 use 2 s bins with a last bin of "10 s+". Mode 2 uses bins of ⌈L/6⌉ s plus a separate "ran out" bin.

```sql
SELECT CASE WHEN outcome = 'timed_out' THEN -1
            ELSE MIN(response_ms / :binMs, :lastBin) END AS bin,
       outcome, COUNT(*) AS n
FROM attempt WHERE game_id = :gameId
GROUP BY bin, outcome ORDER BY bin;
```

**Q3 Ten slowest problems** (any outcome; ties broken by order played)

```sql
SELECT seq, op, left_operand, right_operand, correct_answer, given_answer, outcome, response_ms
FROM attempt WHERE game_id = :gameId
ORDER BY response_ms DESC, seq ASC LIMIT 10;
```

**Q4 Skipped, wrong and timed-out problems**

```sql
SELECT seq, op, left_operand, right_operand, correct_answer, given_answer, outcome
FROM attempt WHERE game_id = :gameId AND outcome <> 'right' ORDER BY seq;
```

**Q5 Previous best** (inside the completion transaction)

```sql
SELECT MAX(score) AS prev_best FROM game
WHERE profile_id = :profileId AND config_key = :configKey
  AND status = 'completed' AND id <> :gameId;
```

**Q6 History series per mode** (points, counts, best-so-far per config key)

```sql
SELECT g.id, g.started_at, g.config_key, g.score, g.record_state, g.versus_result,
       SUM(a.outcome = 'right')                  AS n_right,
       SUM(a.outcome = 'wrong')                  AS n_wrong,
       SUM(a.outcome IN ('skipped','timed_out')) AS n_skipped,
       MAX(g.score) OVER (PARTITION BY g.config_key ORDER BY g.started_at
                          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS best_so_far
FROM game g LEFT JOIN attempt a ON a.game_id = g.id
WHERE g.profile_id = :profileId AND g.mode = :mode AND g.status = 'completed'
GROUP BY g.id
ORDER BY g.started_at DESC
LIMIT 50;
```

**Q7 Lifetime totals** (completed games only)

```sql
SELECT a.outcome, COUNT(*) AS n
FROM attempt a JOIN game g ON g.id = a.game_id
WHERE a.profile_id = :profileId AND g.status = 'completed'
GROUP BY a.outcome;
```

**Q8 Familiarity grid for one operation.** This takes the last 10 attempts per cell from any game, abandoned ones included (A7). The median is computed with window functions, because SQLite has no MEDIAN aggregate.

```sql
WITH last10 AS (
  SELECT fact_row, fact_col, outcome, response_ms
  FROM (
    SELECT fact_row, fact_col, outcome, response_ms,
           ROW_NUMBER() OVER (PARTITION BY fact_row, fact_col ORDER BY id DESC) AS rn
    FROM attempt
    WHERE profile_id = :profileId AND op = :op
  )
  WHERE rn <= 10
),
counts AS (
  SELECT fact_row, fact_col, COUNT(*) AS n, SUM(outcome = 'right') AS n_right
  FROM last10 GROUP BY fact_row, fact_col
),
rights AS (
  SELECT fact_row, fact_col, response_ms,
         ROW_NUMBER() OVER (PARTITION BY fact_row, fact_col ORDER BY response_ms) AS k,
         COUNT(*)     OVER (PARTITION BY fact_row, fact_col)                      AS m
  FROM last10 WHERE outcome = 'right'
),
medians AS (
  SELECT fact_row, fact_col, AVG(response_ms) AS median_ms
  FROM rights WHERE k IN ((m + 1) / 2, (m + 2) / 2)      -- middle one (odd m) or two (even m)
  GROUP BY fact_row, fact_col
)
SELECT c.fact_row, c.fact_col, c.n, c.n_right, m.median_ms
FROM counts c LEFT JOIN medians m USING (fact_row, fact_col);
```

Cells missing from the result have 0 attempts. The cell detail sheet uses the same `last10` CTE filtered to one cell, ordered by id, for its outcome strip.

**Q9 and Q10** (per-fact rows and pace baselines for the adaptive selector) are in §4.8.

### 7.4 Familiarity classification

```ts
export type CellStatus =
  | { kind: 'na' }                                   // ÷ with divisor 0
  | { kind: 'notTried'; n: number }                  // n < 3
  | { kind: 'unreliable'; n: number; misses: number }// misses / n > 0.20
  | { kind: 'known'; level: 1 | 2 | 3 | 4 | 5; medianMs: number; n: number };

const BANDS_MS = [2000, 3000, 5000, 8000];            // A14: <2 s → level 5 … ≥8 s → level 1

export function classifyCell(op: Op, row: number, n: number, nRight: number, medianMs: number | null): CellStatus {
  if (op === 'div' && row === 0) return { kind: 'na' };
  if (n < 3) return { kind: 'notTried', n };
  const misses = n - nRight;                          // wrong + skipped + timed_out
  if (misses / n > 0.2) return { kind: 'unreliable', n, misses };
  const ms = medianMs!;                                // ≥ 3 rights guaranteed here
  const level = ms < BANDS_MS[0] ? 5 : ms < BANDS_MS[1] ? 4 : ms < BANDS_MS[2] ? 3 : ms < BANDS_MS[3] ? 2 : 1;
  return { kind: 'known', level, medianMs: ms, n };
}
```

`level` feeds the designer's `heatStop(theme, level)` directly, because the designer's stops run from slow and weak (1) to fast and strong (5). With 10 attempts, 2 misses still shade the cell and 3 misses make it unreliable. With 3 or 4 attempts, a single miss makes it unreliable.

### 7.5 Backup and export formats

**JSON backup** (`mathfacts-backup-YYYY-MM-DD.json`). Restore validates `format`, `schemaVersion` and every row as specified below, then replaces all data in one transaction (A21, A41).

```json
{
  "format": "mathfacts-backup",
  "schemaVersion": 1,
  "exportedAt": "2026-12-05T18:00:00Z",
  "appVersion": "1.0.0",
  "profiles": [], "gameCards": [], "games": [], "attempts": [], "settings": {}
}
```

**Restore validation (A41).** Restore reads a picked file only after these checks, in this order. Any failure changes nothing and shows the restore error state (§8.2).

1. **Size.** At most 64 MB, checked before the file is read.
2. **Shape.** Valid JSON nested no deeper than 8 levels; `format` and `schemaVersion` match (a newer schema is rejected); no unknown keys at any level; no `__proto__`, `constructor` or `prototype` keys (the worklets crash in §13.4).
3. **Values.** Every number is a safe integer inside its column's range (`1e400` and fractions fail); every string has a length limit; nicknames follow A22 and A42 (1–16 characters, no control, bidirectional or zero-width characters, unique ignoring case); enums match the schema's CHECK sets; at most 8 profiles.
4. **Integrity.** IDs are unique; every card, game and attempt points to an existing parent; each `config_json` passes `validateConfig` and its stored `config_key` equals the recomputed key; `game.score` equals the sum of attempt points for completed games (A23).
5. **Settings.** Only a whitelist (`onboarding_done`, `last_profile_id`) is imported. Gate state (`gate_failures`, `gate_locked_until`, the unlock time) is never read from a backup.
6. **Apply.** The pre-restore snapshot is written first (below). The restore then runs in one transaction followed by `PRAGMA foreign_key_check`, and rolls back on any error. A `restore_in_progress` marker is set before and cleared after; a launch that finds it set starts in safe mode (§6.7).

Validation is one pure function, `validateBackup`, covered by a fast-check fuzz suite (§14.3).

**Undo snapshots (A39, A41).** Before Delete all, Restore, Delete profile and Reset, the app writes a JSON backup in the same format to `undo/undo-<timestamp>.json` in the app's private documents area, outside the SQLite folder, so OS backups do not include it. Data then shows **Undo last change** for 24 hours. The file is deleted after 24 hours, or when the next snapshot replaces it.

**CSV** (`mathfacts-attempts-YYYY-MM-DD.csv`) is one flat file, one row per attempt, with game context repeated. Columns: profile, game\_id, game\_started\_at (ISO), mode, config\_key, game\_status, seq, problem ("7 × 8"), correct\_answer, given\_answer, outcome, points, response\_ms. Files are written with `expo-file-system` and handed to the OS share sheet (`expo-sharing`). Both actions sit behind the parental gate and its step-up challenge (§8.2).

**Export hygiene (A43).**

- Every text cell that starts with `=`, `+`, `-`, `@`, a tab, CR or LF gets a leading `'`, and every cell is quoted as RFC 4180 requires (commas, quotes and newlines). Numeric columns (`points`, `response_ms` and the other integers) are exempt, so a score of -1 stays a number. The only free text in the file is the nickname, and nicknames also reject control characters (A42).
- Exports are written to the cache directory, never the documents directory, and deleted after the share sheet closes. A sweep at launch deletes any that remain.
- The raw-database recovery export (§6.7) copies a consistent snapshot: a WAL checkpoint first, then the file.
- A short notice before sharing says that the file leaves the app once shared.

## 8. Screens and navigation

### 8.1 Navigation map

```mermaid
flowchart TD
    Launch(["App launch: open DB, migrate, load fonts"]) --> First{"First run?"}
    First -- yes --> Welcome["Welcome and privacy promise"]
    Welcome --> Gate["Parental gate"]
    First -- no --> Picker["Profile picker"]
    Picker -->|"tap a child"| Home["Child home"]
    Picker -->|"Grown-ups"| Gate
    Home -->|"Grown-ups"| Gate
    Gate --> Dash["Parent dashboard"]
    Dash --> Profiles["Profiles: add, edit, delete"]
    Dash --> Setup["Game setup: mode, settings, operations, opponent"]
    Dash --> Settings["Settings: sound and haptics per child"]
    Dash --> Data["Data: export, restore, reset"]
    Dash --> Privacy["Privacy policy"]
    Dash --> Progress
    Profiles --> ThemePick
    Setup -->|"Save card"| Home
    Setup -->|"Start now"| Play
    Home -->|"game card or Play again"| Play["Play: countdown, answering, feedback"]
    Home --> Progress["Progress: history"]
    Home --> Facts
    Home --> ThemePick["Theme picker"]
    Progress --> Facts["Fact maps: + − × ÷"]
    Progress -->|"tap a game"| Results
    Facts --> Cell["Fact detail sheet"]
    Play -->|"pause or app leaves foreground"| Paused["Paused overlay"]
    Paused -->|"Resume, then 3-2-1"| Play
    Paused -->|"End game"| Home
    Play -->|"game over"| Results["Results"]
    Results -->|"Play again"| Play
    Results --> Facts
    Results -->|"Done"| Home
```

On first run the gate leads straight to "Add your first child" and then to game setup, so a parent goes from install to a first game in under two minutes.

### 8.2 Screen inventory

**Startup** (`app/_layout.tsx`)

- Contents: the splash (light and dark variants, following the OS) while the database opens, migrations run, `in_progress` games are swept to abandoned, fonts load and the last profile is read.
- States: loading (no spinner unless it takes over 1 s); migration failure ("Something went wrong opening saved games", with **Try again** and a gated **Export data**).

**Welcome** (`/welcome`, first run only)

- Contents: three short lines (what the game is; everything stays on this device; a grown-up sets up games) and a **Set up (grown-up)** button that opens the gate.
- States: shown until `onboarding_done` is set.

**Profile picker** (`/`, Sunny Squares theme)

- Contents: up to 8 large tiles (glyph, colour and nickname), plus a small **Grown-ups** button at the bottom.
- States: 0 profiles leads to Welcome; with exactly 1 profile, launch opens that child's home directly; with 8, "Add child" is hidden in the parent area.

**Child home** (`/child/[profileId]`)

- Contents: "Hi, Maya"; a large **Play again** card for the last card played; the list of game cards ("Sprint · 3 min · + − × ÷ · Best 50"); **Progress**, **Fact maps** and **Themes** buttons; **Switch player** (when there are 2 or more profiles); **Grown-ups**.
- States: no cards yet ("Ask a grown-up to set up a game", with the Grown-ups button); a one-time notice after an abandoned game; "Best —" on a card never completed.

**Parental gate** (`/gate`, modal)

- Contents: "Grown-ups only: type this number", a random number in words between 1,000 and 9,999 ("four thousand six hundred twelve"), a digit field using the app keypad, and **Cancel**.
- States: a wrong entry gets a fresh challenge; after 3 wrong entries there is a cooldown with a visible countdown: 30 s the first time, 2 min the second time and 10 min from the third time on. The cooldown is kept when the app is closed or restarted, and a correct entry clears it (A39). Success returns to the requested parent route if it passes the returnTo allowlist (A40). Before Delete all, Restore, Delete profile, Reset and Export, the gate asks again, even when unlocked, with a fresh and longer challenge (a six-digit number in words); a correct answer allows that one action.

**Parent dashboard** (`/parent`)

- Contents: one row per child (glyph, nickname, last played, games this week) with **New game**, **Progress** and **Edit**. Also **Add child**, **Settings**, **Data**, **Privacy policy** and **Lock**.
- States: no profiles ("Add your first child"); maximum profiles reached ("Add child" disabled with the reason).

**Profile add / edit** (`/parent/profiles/new`, `/parent/profiles/[id]`)

- Contents: a nickname field (1–16 characters, with the hint "Use a nickname, not a full name"), 8 colour swatches, 8 shape glyphs, theme (opens the picker), sound on/off, haptics on/off, **Reset progress** and **Delete profile**.
- States: validation errors (empty, too long, unusable characters, duplicate nickname ignoring case); delete and reset need the step-up challenge, then a 3 s hold-to-confirm, and name the consequence ("Deletes Maya's 42 games. This can't be undone.").

**Game setup** (`/parent/setup/[profileId]`)

- **Mode:** a segmented control (Sprint, Countdown, Versus) with one line each.
- **Sprint:** a Length stepper, 3–10 min (default 3).
- **Countdown:** a Seconds-per-problem stepper, 2–20 (default 5), with "20 problems" as fixed text. With a screen reader on, a hint suggests 10 s or more (A24).
- **Versus:** an Opponent control (Easy, Medium, Hard, Custom) with a plain line: "Takes about 4 s. Right about 6 in 10. Sometimes skips." Custom adds three steppers (accuracy 0–100% in 5% steps, skip 0–100% in 5% steps, average 1–10 s in 0.5 s steps) and shows the derived "slowest: 16 s". Length is fixed at 5 min.
- **Operations picker:** four toggle chips (+ − × ÷), multi-select, all on by default. The last selected chip cannot be turned off, with the hint "Pick at least one".
- **Practice focus:** a segmented control (Off, Gentle, Strong; default Gentle) with one line each: "Every fact equally often", "More practice on tricky facts; most answers stay right" and "Even more tricky facts; expect more misses". It applies in every mode (§4.5).
- **Summary:** "Right +3 · Skip 0 · Wrong −1", plus the child's best for this exact setup.
- **Actions:** **Start now** saves the card and opens Play; **Save for later** returns to the dashboard. A setup identical to an existing card reuses that card.

**Play** (`/play/[gameId]`; countdown, answering, feedback and pause are states of one screen)

- **Layout, top to bottom:**
  - top bar: pause, the `<Timer>` variant and the score;
  - the problem line (theme `problem` size);
  - the `<AnswerSlot>` variant;
  - the feedback line;
  - Skip;
  - the `<Keypad>` (⌫ 0 ✓ on the bottom row).
  - Decorations never appear on the play area.
- **Sprint:** the total timer plus m:ss.
- **Countdown:** the per-problem timer plus `<CountdownProgress>` (k of 20).
- **Versus:** a scoreboard "You 24 · \[robot or owl\] Computer 21" with a leader chevron, plus the 5:00 timer.
- **States:**
  - countdown (3-2-1);
  - answering (✓ disabled while the entry is empty);
  - feedback for right, wrong, skipped and timed out, via the theme's `<AnswerFeedback>`;
  - paused (overlay);
  - finished (replaced by Results).
- The timer never changes colour as time runs low.

**Paused overlay**

- Contents: "Paused", the score so far, **Resume** (primary) and **End game** (secondary, with a confirm).
- States: normal; pause cap exceeded ("This game was paused for a long time, so it won't be scored", with **OK**, which goes home).

**Results** (`/child/[profileId]/results/[gameId]`)

- **Header:** points in the theme's `resultPoints` size, and a record badge (highlight fill with icon and text): "New record · Best was 41", "Matched your best", "First score for these settings", or "Best is 63". Versus adds "You 47 · Computer 39 · You won" (or "Computer won" or "Tie").
- **Counts:** ✓ right, ↷ skipped, ✕ wrong (timed out included in skipped, with "3 ran out" beneath), and accuracy.
- **Time per problem:** a histogram stacked by outcome, with hatched wrong segments, a legend with icons, and a table toggle.
- **Slowest 10:** fact, time ("9.4 s" or "ran out") and an outcome icon.
- **Skipped or wrong:** "7 × 8 = 56 · you wrote 54", "12 − 5 = 7 · skipped", "8 + 7 = 15 · ran out".
- **Actions:** **Play again**, **Fact map** and **Done**. Opened from history, it shows **Back** only.
- **States:** nothing answered ("No problems answered this time"); no misses ("Nothing skipped or wrong").

**Progress / history** (`/child/[profileId]/progress`)

- Contents:
  - mode tabs (Sprint, Countdown, Versus);
  - a points-per-game line (last 10, last 30, all) with a best-so-far step line and record markers;
  - a setup filter chip when the child has several cards for the mode;
  - stacked right/skipped/wrong bars per game;
  - lifetime totals;
  - Versus win/loss/tie counts;
  - a list of games that open their results.
- States: no games in this mode ("No Countdown games yet"); one game (single points, no line).

**Fact maps** (`/child/[profileId]/progress/facts?op=mul`)

- Contents: tabs for + − × ÷; the 13 × 13 grid with the axis titles from §3.1; the legend (five levels from slower to faster, "Often wrong", "Not tried yet", and "÷ 0 not used" on the ÷ tab); a **Show as list** toggle ("Often wrong" first, then slowest, then not tried).
- Cell detail sheet: see §3.4.
- States: loading; no attempts yet (all cells "not tried" plus "Play a few games to fill in your map").

**Theme picker** (`/child/[profileId]/themes`, also reachable from profile edit)

- Contents: four preview tiles drawn with each theme's tokens (background, a key, the timer style and the name and description from `themes.ts`), plus **Automatic**. The choice applies at once, and "Themes change the look, not the scores" is shown underneath.
- States: the current choice is selected; Automatic is selected for a new profile and shows which theme is active right now. While Automatic is selected, a "Light look" row offers Sunny Squares, Squared Paper and Cairn for the daytime theme (A35); at night, or when the device is in dark mode, Automatic shows Lantern Hour. A change of device appearance during a game waits until the game ends.

**Parent settings** (`/parent/settings`)

- Contents: sound and haptics switches per child, app version, and **Lock parent area**.

**Data** (`/parent/data`)

- Contents: **Export backup (JSON)**, **Export results (CSV)**, **Restore from backup**, **Reset a child's progress** (keeps the profile and cards) and **Delete all data** (back to Welcome). After a restore, a reset or a delete, Undo last change is offered for 24 hours (A39).
- States:
  - step-up challenge before export, restore, reset and delete (A39); exporting (progress, then the share sheet);
  - restore preview ("3 children, 120 games, 6,400 answers. This replaces everything on this device.") with a hold-to-confirm;
  - restore errors (wrong file, over 64 MB, newer schema, corrupt or inconsistent rows; §7.5), and nothing changes on error.

**Privacy policy** (`/parent/privacy`)

- Contents: the full policy as in-app text (§11.4), its effective date, and a contact email for the developer.

## 9. Theming system

### 9.1 Source of truth

The designer's `/home/claude/ui-options/themes.ts` is copied verbatim to `src/theme/themes.ts` and is never edited by app developers. It exports:

- `Theme`, `ThemeId` (`'squaredPaper' | 'cairn' | 'lanternHour' | 'sunnySquares'`) and the variant types;
- `themes`, `themeOrder`, `defaultThemeId` (`sunnySquares`) and `darkThemeId` (`lanternHour`);
- the helpers `getTheme()`, `heatStop()` and `keyCornersAt()`.

The app adds behaviour only: a provider, hooks and variant components. A later designer update is a file replacement followed by `tsc`.

| Token group | Drives |
| --- | --- |
| `colors` (background, surface, raised, sunken, text, accent, highlight, progressFill, outline, gridLine, focusRing, status, chart, heat) | Every surface, text, status icon, chart and heat-map cell |
| `typography` (fonts, sizes incl. `problem` / `answerDigit` / `resultPoints`, weights, `fontVariant` tabular numerals) | All text. `fontFamily` comes from `typography.fonts`, because on Android the weight lives in the family name |
| `radii` (incl. per-key `keyCorners`, `heatCell`), `borderWidths`, `shadows` (`boxShadow` strings) | Keys, cards, slots, cells |
| `spacing`, `layout` (`minTapTarget` 48, `keyHeight`, `keyGap`, `gridSize`, `badgeTiltDeg`) | Layout and keypad geometry |
| `motion` (durations, bezier easings, `timerUpdate`, `wrongAnswerHoldMs`, `reducedMotion`) | Animations, timer stepping, feedback hold (A4) |
| `feedback` (sound set, volume, which events sound; haptic hints) | Sound and haptics (§6.10) |
| `variants` | Which component implementation renders (§9.3) |

### 9.2 The four themes at a glance

|  | Squared Paper | Cairn | Lantern Hour | Sunny Squares |
| --- | --- | --- | --- | --- |
| Scheme | light | light | dark | light |
| Font | Atkinson Hyperlegible | Nunito | Lexend | Fredoka |
| `answerSlot` | digitSquares | stoneSlot | pill | digitSquares |
| `timerStyle` | bar | pebbles | ring (tap to pause) | bar |
| `keyShape` | square | pebble | circle | chunkyRounded |
| `progressStyle` | counter | pebblePath | counter | starPath |
| `heatCellShape` | square | pebble | circle | rounded |
| `feedbackMotion` | pencil | settle | fade | hop |
| `background` | grid | plain | plain | wobblyGrid |
| `decoration` | none | none | none | doodles |
| `opponent` | Computer (robot) | Computer (robot) | Owl (owl) | Computer (robot) |
| `timerUpdate` | continuous | perSecond | continuous | continuous |
| `wrongAnswerHoldMs` | 1200 | 1400 | 1500 | 1300 |

Sprint and Versus step their timer in every theme (A31, §6.9), so the `timerUpdate` row decides only how Countdown's per-problem timer moves. Automatic (A35) resolves to Lantern Hour or the profile's light theme (§9.4).

### 9.3 Variant components

Each variant component has one props interface and a registry typed `Record<VariantUnion, Component>`. If the designer adds a variant value, the registry stops compiling until someone implements it.

```ts
import type { TimerVariant } from '@/theme/themes';

export interface TimerProps {
  totalMs: number;
  remainingMs: number;                 // engine value at the start of this answering segment
  running: boolean;                    // false during countdown, feedback and pause
  progress: SharedValue<number>;       // 1 → 0: set in steps for Sprint and Versus, withTiming for Countdown (§6.9)
  onPausePress?: () => void;           // the ring variant is also the pause control
  accessibilityLabel: string;          // "2 minutes 14 seconds left"
}

const TIMERS: Record<TimerVariant, React.ComponentType<TimerProps>> = {
  bar: BarTimer,
  pebbles: PebbleTimer,
  ring: RingTimer,
};

export function Timer(props: TimerProps) {
  const Impl = TIMERS[useTheme().variants.timerStyle];
  return <Impl {...props} />;
}
```

| Component | Variant key | Implementations | Notes |
| --- | --- | --- | --- |
| `<AnswerSlot>` | `answerSlot` | DigitSquares (3 squares), StoneSlot (inset pebble), Pill (outlined, caret) | Props: `entry`, `maxDigits = 3`, `state` (idle, right, wrong) |
| `<Timer>` | `timerStyle` | BarTimer, PebbleTimer, RingTimer | Pebbles: one stone per second for Countdown (2–20 stones). For long clocks, 10 stones of total/10 each (proposal; designer to confirm, §16.2) |
| `<Keypad>` / `<Key>` | `keyShape` | square, pebble (corners cycle `keyCornersAt(theme, i)`), circle (`keyHeight` = diameter), chunkyRounded (flat offset shadow; press moves 3 px) | Same 4 × 3 layout in every theme |
| `<CountdownProgress>` | `progressStyle` | Counter ("Problem 8 of 20"), PebblePath, StarPath (20 marks) | Path variants still expose "Problem 8 of 20" to screen readers |
| `<HeatMapCell>` | `heatCellShape` | square, pebble, circle, rounded | Fill from `heatStop(theme, level)`; special states from `colors.heat` (§9.5) |
| `<AnswerFeedback>` | `feedbackMotion` | Pencil (tick draws on; soft strike-through), Settle (4 px nod; engraved answer), Fade, Hop (4 px hop once) | All collapse to `motion.reducedMotion` |
| `<ScreenBackground>` | `background` | plain, grid, wobblyGrid (`colors.gridLine`, `layout.gridSize`) | Child play and results screens only; parent screens always `plain` |
| `<Decorations>` | `decoration` | none, doodles (paper tape, star, cloud) | Never on the play area |
| `<OpponentBadge>` | `opponent` | robot icon, owl icon, with `opponent.name` | Versus scoreboard and results |

### 9.4 Applying and persisting themes

- **Storage.** `profile.theme_pref` holds a `ThemeId` or `'auto'`, and `'auto'` is the default for new profiles (A16, A35). `profile.light_theme` holds the light theme that Automatic uses: `sunnySquares` (the default), `cairn` or `squaredPaper`.
- **Provider.** `child/[profileId]/_layout.tsx` wraps its routes in `<ThemeProvider pref={profile.theme_pref} lightTheme={profile.light_theme}>`. A fixed `theme_pref` is used as it is, whatever the device does. The provider exposes `useTheme()` and `useThemedStyles(factory)`, which memoises one StyleSheet per theme id.
- **Automatic.** Automatic follows the device appearance from `useColorScheme()`: `'dark'` gives `darkThemeId` (Lantern Hour), and `'light'` or an unknown value gives the profile's `light_theme`. Picking Automatic writes `'auto'`; the picker's "Light look" row writes `light_theme`, and picking a fixed theme never changes it (§8.2). The result is resolved when a screen mounts and stays fixed from the 3-2-1 countdown until the results screen opens, so a change of device appearance (a scheduled dark mode, for example) cannot swap the timer or keypad mid-game; it applies from the next screen. Until Lantern Hour is built in P5, `darkThemeId` falls back to Sunny Squares. `game.theme_id` records the resolved theme.
- **Parent and picker screens.** Parent routes use the current profile's resolved theme with the background forced to `plain` and decorations set to `none`, as the designer specifies. The profile picker and Welcome use `defaultThemeId`.
- **Changing theme.** Picking a theme writes `UPDATE profile SET theme_pref = ?`, updates context at once, and swaps the preloaded sound set. All four font families load at startup through `useFonts` from the `@expo-google-fonts/*` packages. The font files are bundled, not downloaded. Only the weights `themes.ts` names are loaded.
- **System chrome.** `expo-status-bar` follows `theme.statusBarStyle`. The splash screen has light and dark variants that follow the OS.
- **Shadows.** The designer's `boxShadow` strings need the New Architecture, which SDK 58 uses. Verify inset and offset shadows on Android 7–8 devices. Where they fail, use the designer's fallback note: draw the flat offset shadow with an offset View.
- **Scores.** No score, record or statistic reads the theme, and feedback hold times cannot change scores (A4). `game.theme_id` is stored for playtest analysis only.

### 9.5 Heat-map cell styles

| Status (§7.4) | Style source | Look |
| --- | --- | --- |
| known, level 1–5 | `heatStop(theme, level)` | Solid fill: lighter (slower) to darker (faster) in light themes; dim to brighter amber in Lantern Hour |
| unreliable (> 20% missed) | `colors.heat.unreliable` | White fill, 45° hatch every 4 px in `patternColor`, solid outline |
| not yet tried (< 3 attempts) | `colors.heat.unseen` | Squared Paper and Sunny Squares: dashed outline, no fill. Cairn: inset hollow. Lantern Hour: solid thin outline |
| not applicable (÷ row 0) | `colors.surface` + `textMuted` label | One muted band, "÷ 0 is not used" |
| selected | `colors.heat.selectedRing` | Ring around the tapped cell |

### 9.6 Dark-theme considerations (Lantern Hour)

- **No pure black, no pure-white text.** The background is #262B38 and text #E9E5DA, to limit halation. Lexend at regular weight, because strokes look heavier on dark.
- **Depth.** Elevation comes from surface steps (#262B38 → #313849 → #3B4357), not shadows; the theme has none.
- **Heat map.** Familiarity grows brighter (glows) rather than darker, and the stops stay dim (top stop #C1A577) so a well-known map never glares.
- **Unreliable cells.** They use #FFFFFF as the spec requires, at 14.1:1 against the background, the brightest thing on screen. The hatch and the #6F7486 outline soften it. A dim-room review in Phase 5 checks for glare. If it glares, the designer can change the token (for example to #E9E5DA) without any code change. See open question 13.
- **Status colours** are lightened for dark (correct #8FC1AE, wrong #D9A0A0) and keep 4.5:1 or better on surfaces.
- **Splash.** The splash follows the OS appearance, so a child on Lantern Hour at night does not get a white flash at launch.

### 9.7 Contrast and accessibility checks

`theme.contrast.test.ts` runs in CI over every theme in `themes`. It asserts:

- WCAG contrast of 4.5:1 or more for `text` and `textMuted` on `background` and `surface`, for `text` on `raised` and `highlight`, and for `textOnAccent` on `accent`;
- 3:1 or more for `status.correct`, `status.wrong` and `status.skip` on `surface`, for `focusRing` on `background`, and for `progressFill` on `sunken` (the timer against its track);
- heat stops strictly monotonic in CIELAB L\*, with adjacent ΔE of at least 7;
- `heat.unreliable.pattern === 'hatch'`, and `heat.unseen` uses a dashed border, an inset or a fill different from the stops, so the special states never rely on colour alone;
- every font family referenced in `typography.fonts` is registered in `fonts.ts`.

**Results for the delivered `themes.ts`** (computed 2026-12-05):

| Pair | Squared Paper | Cairn | Lantern Hour | Sunny Squares |
| --- | --- | --- | --- | --- |
| text / background | 11.48 | 9.17 | 11.24 | 9.79 |
| textMuted / background | 5.35 | 4.84 | 6.43 | 5.11 |
| textOnAccent / accent | 6.50 | 4.73 | 7.28 | 5.49 |
| status.wrong / surface | 5.17 | 4.77 | 5.29 | 4.51 |
| status.skip / surface | 4.23 | 4.56 | 4.53 | 4.22 |
| status.skipSoft / surface | 2.19 | 2.13 | 3.05 | 1.97 |
| progressFill / sunken (timer on track) | 5.58 | 3.37 | 7.98 | **1.67** |
| heat stops L\* (slow → fast) | 69 → 32 | 68 → 34 | 40 → 69 | 71 → 40 |
| adjacent heat-stop ΔE (CIE76) | 9.4–9.7 | 8.4–8.8 | 7.9–8.1 | 8.4–8.7 |

All text pairs pass AA, and the heat ramps are monotonic and evenly spaced. Two items go back to the designer:

1. **Sunny Squares timer.** `progressFill` (#9DBDD0) on its track is 1.67:1. The m:ss readout carries the same information, but the bar should get the 2.5 px `outline` or a darker fill to reach 3:1.
2. **`skipSoft` chart fills.** They are about 2:1 in three themes. Chart code draws them with a 1 px `status.skip` outline and a dot pattern, so skipped segments are distinguishable without colour.

The manual checks in §10 cover what automation cannot: focus order, labels, Dynamic Type and reduce motion.

## 10. Accessibility and child-UX guidelines

### 10.1 Accessibility requirements

- **Screen readers (VoiceOver, TalkBack):**
  - Every control has a role and label: keypad keys are "7", "Delete" and "Check answer"; "Skip" and "Pause" are labelled.
  - The problem is read in words ("56 divided by 8"). When a new problem appears it is announced politely with `AccessibilityInfo.announceForAccessibility`, and focus stays on the keypad.
  - Feedback is announced: "Right, plus 3", or "Answer: 56. Minus 1".
  - The timer is not announced continuously. Focusing it reads the time left, and in Sprint and Versus a polite announcement comes once per minute.
- **Timing.** With a screen reader on, Countdown setup suggests 10 s or more (A24). No timer ever starts before the 3-2-1 countdown ends.
- **Text size.** Parent screens and lists support Dynamic Type and font scale up to 200%. Play-screen numerals are already 38–68 pt, and the play screen caps `maxFontSizeMultiplier` at 1.3 so the keypad never overflows.
- **Touch.** Targets are at least 48 × 48 pt (`layout.minTapTarget`), and keys are 48–58 pt tall. Skip sits away from ✓.
- **Never colour alone.** Outcomes always pair colour with icons (✓ right, ✕ wrong, ↷ skipped, ⏱ ran out). Wrong segments are hatched. Heat-map special states use a pattern or an outline. The Versus leader gets a chevron, and the record badge carries text.
- **Motion.** The OS reduce-motion setting swaps all movement for fades or nothing. Nothing flashes more than 3 times per second (WCAG 2.3.1). There is no parallax and no looping animation.
- **Sound.** Sound never carries information that is not also on screen. It is off by default.
- **Fonts.** Hyperlegible, reading-friendly faces (Atkinson Hyperlegible, Lexend) and tabular numerals throughout.

### 10.2 Child-UX guidelines

- **Reading.** The play screen needs no reading beyond numbers and a few one-word labels with icons.
- **Fixed positions.** Keypad, Skip and ✓ sit in the same place in every theme; themes change shapes, never positions.
- **One main action per screen.** The primary button is the only solid accent fill.
- **Calm feedback.** No confetti, streak counters, leaderboards, timed rewards, notifications, ads or "come back" nudges. A loss reads "Computer got more points this time", never "You lost!".
- **Negative scores, explained once.** The first time a game ends below zero, a single neutral line explains: "Wrong answers take away 1 point. Skipping takes away nothing."
- **Skip as strategy.** Skip is always visible and costs nothing, and the results screen lists skipped facts as things to practise, not failures.
- **Timers stay calm.** They never turn red and there are no ticking sounds. The last seconds look like every other second.
- **Boundaries.** A child cannot change game settings, reach export or reset, or leave the app through any link without the gate.
- **Language.** Short second-person sentences, numerals rather than number words, and no idioms.

## 11. Privacy and store compliance

### 11.1 COPPA and why local-only keeps it simple

The amended COPPA Rule was published on 2025-04-22, took effect on 2025-06-23 and required full compliance by 2026-04-22 ([summary](https://www.finnegan.com/en/insights/articles/coppas-amended-rule-is-now-in-full-effect-what-operators-need-to-know.html)). Operators that collect children's personal information now need:

- separate verifiable parental consent before disclosing it to third parties for non-integral purposes;
- a written information security program;
- a written retention policy with a deletion timeframe, published in the privacy notice;
- expanded notices that name third-party recipients.

Biometric identifiers are now personal information.

This app collects nothing in that sense. Nothing leaves the device, the developer never receives, stores or discloses any child's data, there are no third parties or SDKs that transmit data, and no persistent identifier is created for tracking. Consent, disclosure, security-program and retention duties have nothing the developer holds to attach to. The privacy policy can say so plainly: "We collect nothing. Data stays on this device until you delete it or uninstall the app."

The design keeps this true by construction: lint bans network APIs, every Android build except development has no `INTERNET` permission, and there are no OTA updates. Any future network feature (cloud sync, analytics, crash reporting, remote config) must trigger a fresh COPPA review first. This is a product analysis, not legal advice; have counsel review the policy before submission.

**Diagnostics in v1.** v1 still collects no data over the network. The app keeps a local diagnostics log with no child data and no identifiers, and a parent may send a scrubbed report from their own mail app (§6.13). Network telemetry is deferred to a later productization plan (A46) and needs a COPPA and store review first.

**Open item: privacy label.** Whether a parent-sent diagnostics report keeps the App Store label "Data Not Collected" and the Play Data safety answer "no data collected" is an interpretation of Apple's optional-disclosure test and Google's sharing rules, not a confirmed rule. The client chose no legal review now (A46), so the question stays open. It needs an answer before the App Privacy and Data safety forms are filled in (P6, P8).

### 11.2 Apple Kids Category

- [ ] Choose one Kids age band in App Store Connect: 5 and under, 6–8 or 9–11 (open question 2; 6–8 recommended).
- [ ] Guideline 1.3: no links out, purchases or other distractions except behind a parental gate. No third-party analytics or advertising. No personally identifiable or device information sent to third parties.
- [ ] Guideline 5.1.4: no third-party analytics or advertising, and comply with COPPA and GDPR. Do not ask for a birthdate.
- [ ] Guideline 5.1.1(i): privacy policy link in App Store Connect metadata and inside the app (`/parent/privacy`).
- [ ] Parental gate is an adult-level task and not arithmetic (A15). Its cooldown escalates, and destructive actions and export need a longer step-up challenge (A39). The App Review notes explain how to pass it.
- [ ] App Privacy label: "Data Not Collected" (open item: confirm that a parent-sent diagnostics report keeps it; §11.1, §6.13).
- [ ] Privacy manifest: `NSPrivacyTracking` false, no tracking domains, no collected data types, and required-reason API entries confirmed in the built `.ipa`.
- [ ] Age rating questionnaire: no ads, no messaging, no user-generated content (expect the lowest rating).
- [ ] Export compliance: `ITSAppUsesNonExemptEncryption = false`.
- [ ] Note in the release checklist: once listed in the Kids Category, every later update must keep meeting these rules, even if the category is changed.
- [ ] Declared Age Range, PermissionKit and similar APIs are not needed (no age-dependent features, no social features). Revisit only if features change.

### 11.3 Google Play Families

- [ ] Target audience in Play Console: children only (for example 6–8 and 9–12), so the Families policy applies in full.
- [ ] No transmission of the advertising ID or device identifiers. `AD_ID` blocked, no `AD_ID` request at API 33+.
- [ ] No location, phone-number or Bluetooth permissions. Check the merged manifest's permission list against the allowlist in CI (A38) (`aapt dump permissions`).
- [ ] Only SDKs suitable for child-directed services: audit the dependency tree each release (Expo modules only; no analytics, ads, notifications or `expo-updates`).
- [ ] Privacy policy URL in Play Console and in the app.
- [ ] Data safety form: no data collected, no data shared; users can delete data in the app. Google defines "collection" as data leaving the device; data processed only on the device is not collected (verify the current wording when filling the form).
- [ ] Ads declaration: no ads. IARC content rating questionnaire.
- [ ] Reviewer access instructions describe the gate.
- [ ] If the developer account is a new personal account: run a closed test with the required number of testers (12 for 14 days at last check; verify) before production access. Start it in Phase 5.
- [ ] Optional: opt in to Teacher Approved review.

### 11.4 Privacy policy contents (hosted page plus in-app copy)

1. Who publishes the app, with a contact email for parents.
2. What the app stores on the device: child nicknames, colours, theme choices, game settings and answers with timings. No names, photos, audio, location, contacts or identifiers.
3. What the developer collects: nothing. No accounts, analytics, ads, crash-reporting services or network access. The app keeps a local diagnostics log on the device; it leaves the device only if a parent chooses to send a report from the parent area (§6.13).
4. How parents control the data: view it in the app, export it (JSON/CSV) through the share sheet, reset a child, delete everything, undo a change within 24 hours, or uninstall. If a parent emails an export to the developer for support, the policy says that it is used only to answer that request and then deleted (wording to confirm with counsel).
5. Backups: the device's own iCloud or Android backup may include the app's data, under the parent's account; the developer cannot access it. Android backups hold only the database and need client-side encryption.
6. Children's privacy: COPPA statement. The app is directed to children, collects no personal information, and needs no parental consent.
7. Retention: the developer retains nothing. On-device data persists until deleted or uninstalled.
8. Changes to the policy and its effective date. A material change (any data leaving the device) needs a new review and an updated notice before release.

### 11.5 Engineering guards

- [ ] ESLint bans `fetch`, `XMLHttpRequest` and `WebSocket`, and keeps the engine free of React, React Native and Expo imports.
- [ ] A CI script lists native modules and fails on unexpected ones (analytics, ads, notifications, updates, tracking transparency). The one first-party diagnostics module (§6.13) is on the allowlist.
- [ ] A CI check asserts that every built artifact's permissions and Info.plist keys equal the allowlist (A38, §6.12). No build other than development can request `INTERNET`, and no build requests `AD_ID`, the microphone or background audio.
- [ ] Every release candidate passes the release verification gate: MobSF, the privacy-report diff against the golden file, the SDK and binary scan and a zero-network run (A44, §13.8).
- [ ] Every release candidate runs the full Maestro flow in airplane mode.
- [ ] The E2E build flag (time scale, fixed seeds) is asserted absent from production builds.

### 11.6 Account and credential security

Whoever controls the developer accounts controls the code on children's devices (§13.2). This plan is set up in P0, before the first `npm install`, and the store-side parts are finished in P8 (A37).

- [ ] Phishing-resistant MFA (passkeys or hardware keys, no SMS codes) on the Expo, Apple Developer, Google Play, GitHub and domain-registrar accounts.
- [ ] One Expo robot token, held as a GitHub environment secret with a required reviewer and used only by the release workflow. No long-lived tokens on developer machines.
- [ ] EAS secret variables for anything a build needs. Nothing secret in the repository, `eas.json` or `app.config.ts`.
- [ ] Play App Signing, with an offline copy of the upload keystore and a tested restore of that copy.
- [ ] Google Play managed publishing and a manual App Store release, so an approved build cannot go live without a person.
- [ ] Registrar lock and auto-renew on the privacy-policy domain.
- [ ] Each quarter and before each release: confirm MFA on all accounts, review store user lists, rotate the App Store Connect key and `EXPO_TOKEN`, and rehearse the keystore restore (§13.8).
- [ ] If a compromised dependency version was ever installed, rotate every credential from a clean machine.

## 12. Power and battery

A typical 5-minute game is estimated to use about 0.6–1.2% of a recent phone's battery, and about 1.0–1.7% on an older LCD phone. These are model estimates from the planned design, not measurements of a build; the model is in `/home/claude/plan/power_model.py`. Section 12.5 sets how to measure for real once a build exists, and §12.6 lists what is assumed. Sections 12.1 to 12.3 model the baseline design (continuous timer, a haptic on every key, a light default theme). The changes adopted in §12.4 lower those figures, and §12.5 measures the adopted design.

### 12.1 Estimated battery use

**Typical** = 50% brightness, light theme, continuous timer, haptics on, sound off. **Worst** = 100% brightness, light theme, continuous timer, haptics and sound on. Each cell shows the midpoint, then the low–high range.

| Device class | Typical, 5-min game | Typical, per hour | Worst, 5-min game | Worst, per hour |
| --- | --- | --- | --- | --- |
| iPhone 17 class (OLED, 120 Hz, 14.4 Wh) | 0.8% (0.6–1.1) | 10% (7–13) | 1.8% (1.4–2.2) | 21% (16–26) |
| Mid-range Android (AMOLED, 90/120 Hz, 5,000 mAh) | 0.9% (0.65–1.2) | 11% (8–14) | 1.6% (1.2–2.0) | 19% (14–23) |
| Older or budget LCD phone (60 Hz, 80% battery health) | 1.4% (1.0–1.7) | 16% (12–21) | 1.9% (1.4–2.4) | 23% (17–29) |

At typical settings that is about 10 hours of screen-on play on the iPhone class, 9 on the mid-range Android and 6 on the budget phone. A budget tablet (LCD, 32.4 Wh assumed) lands near the mid-range Android: 0.9% per typical 5-minute game.

### 12.2 Where the power goes

The screen and the phone's own baseline use most of the power; the timer animation is the largest part the app controls. Typical settings, midpoint values:

| Component | iPhone class | Mid-range Android | Budget LCD |
| --- | --- | --- | --- |
| Display | 48% | 41% | 46% |
| SoC, RAM and idle radios | 32% | 35% | 38% |
| Timer animation (continuous) | 16% | 21% | 14% |
| JS timers (4 Hz) | 2% | 1.5% | 1% |
| Haptics (about 1 event a second) | 2.5% | 2% | 1.4% |
| SQLite writes | 0.1% | 0.1% | 0.1% |
| Audio (off by default), app radios | 0% | 0% | 0% |

At 100% brightness with sound on, the display rises to 60–74% and the animation falls to 7–12%. The model runs the animation for the whole game, which overstates its share by roughly 10–20%, because feedback and pause states do not animate.

### 12.3 Light vs dark theme

Lantern Hour is estimated to save roughly 10–30% of whole-device power at typical brightness and 40–60% at full brightness on OLED phones, and about 0–3% on LCD phones and tablets, where the backlight is constant. The reference point is the [Purdue study (2021)](https://www.purdue.edu/newsroom/releases/2021/Q3/dark-mode-may-not-save-your-phones-battery-life-as-much-as-you-think,-but-there-are-a-few-silver-linings.html) on four Pixel and Moto phones with six Google apps: dark mode saved about 3–9% of power at 30–50% brightness and about 39–47% at 100%.

| Whole-device power | iPhone class (OLED) | Mid-range Android (AMOLED) |
| --- | --- | --- |
| 50% brightness, model | 1.42 W to 0.95 W (−33%) | 2.01 W to 1.44 W (−28%) |
| 100% brightness, model | 3.00 W to 1.15 W (−62%) | 3.41 W to 1.62 W (−53%) |
| Purdue, measured on mixed apps | −3 to −9% at 30–50%; −39 to −47% at 100% | same study |

The model sits above Purdue at mid brightness for two reasons. This app is mostly large flat fields, the best case for a dark theme. And the model's brightness assumption at the 50% slider may be high. Treat the model as the upper end and the Purdue figures as the floor.

On OLED, Lantern Hour's `#262B38` background is close to black: the whole Lantern screen emits about 12% of the light-theme pixel power. Its surfaces, text and accent supply nearly all of that, so "not pure black" costs little. Cairn emits about 70% and the two paper themes about 81% of white. On an iPhone-class OLED, a typical 5-minute game is about 0.55% on Lantern Hour against 0.82% on Squared Paper (model). The one bright area is the heat map's white "often wrong" cell fill on Lantern Hour (§9.6, open question 13). Apple's [Power Profiler guidance](https://developer.apple.com/documentation/xcode/measuring-your-app-s-power-use-with-power-profiler.md) also advises lowering average pixel luminance, for example by supporting dark appearance.

### 12.4 Recommendations

The client approved five changes on 2026-12-05 (A31–A35, §1.2). They are built into §2.2, §6.9, §6.10, §8.2 and §9.4, and ranked here by estimated effect on a typical OLED phone session. The savings overlap, so they do not add up.

1. **Stepped timer (A31; about 10–20% of total power).** The Sprint and Versus bar and ring advance 4–10 times a second. A continuous linear `withTiming` (§6.9) would keep the GPU, compositor and panel at a high refresh rate for the whole Answering state, and a bar over a 300 s Sprint moves under 1 px a second. Per-problem timers of 2–20 s may stay continuous. Timers animate `transform` (scaleX, rotation, or SVG `strokeDashoffset` through animated props), never `width`, so each update is a UI-thread property change and not a layout commit. The model puts stepwise timing with a low idle refresh at 14–21% less power than continuous at maximum refresh.
2. **Refresh-rate policy (A32; about 5–15%).** Play runs at 60 Hz, and results, heat-map and paused screens fall to the system's idle rate: the timer and keypad do not need 120 Hz (§6.9). On iPhone the app does not set `CADisableMinimumFrameDuration`; without it, third-party animation is not driven above 60 Hz (recollection of Apple's behaviour; verify in Xcode). On Android 11+ the play layout requests 60 Hz through `Window.setFrameRate()` or `preferredDisplayModeId`, in a small local module (0.5 developer-day, §15). Capping at 60 Hz alone saves about 5% in the model.
3. **Automatic as the default theme (A35; about 10–30% on OLED).** New profiles follow the device: Lantern Hour when it is dark, and the profile's light theme (Sunny Squares unless changed) by day (§9.4). Keep the dark surfaces dim, and consider dimming the white unreliable-cell fill on Lantern Hour (open question 13). On LCD phones the theme does not matter and brightness does, so the parent area could show one line: lower brightness saves more battery than any app setting. The app never overrides system brightness.
4. **Timers for the next visible change (A33; about 1–2%).** The pebble steps and the m:ss readout are set for the next second boundary, replacing a 250 ms pebble interval and a 4 Hz readout. The visible value changes at most once a second, so JS wake-ups fall from 4 a second to 1. The engine's single wake-up timer (§6.5) already works this way.
5. **No per-key haptic (A34; about 2–3%).** Correct and time-up haptics stay, at the lightest impact style, behind the parent's switch (A18). This removes about 70% of haptic events.

**Already right in the plan:**

- `expo-keep-awake` is on only during countdown and play, and released on pause and results (§2.5, §6.11).
- Backgrounding pauses the game, and the 10-minute pause cap should keep no run loop alive (verify when building).
- There is no network code, so the app causes no radio power.
- The heat map is 169 memoised static cells and the plan says "nothing loops" on results and idle screens.
- Per-answer SQLite inserts cost under 0.1% of power, so batching them is a durability choice, not a battery one. Sound is off by default.

Two things to confirm when building: that `<ScreenBackground>` layers (`wobblyGrid`, `doodles`) are rasterised once and not re-rendered on every timer frame, and that results, heat-map and paused routes hold no live animation or interval.

### 12.5 Measurement plan and targets

Measure on release builds on real devices once a build exists: the first Instruments pass can run on the Phase 2 build, and the full drain test runs in Phase 7 (§15). A development build inflates JS cost, so it is not used for numbers.

| Tool | Platform | Use |
| --- | --- | --- |
| [Xcode Instruments, Power Profiler](https://developer.apple.com/documentation/xcode/measuring-your-app-s-power-use-with-power-profiler.md) | iPhone on iOS 26+, iPad on iPadOS 26+ | Per-app CPU, GPU and display lanes, display brightness and thermal state. Overall power reads 0 while charging, so use wireless debugging. Also available untethered as a Performance Trace. |
| [Android Studio Power Profiler](https://developer.android.com/studio/profile/power-profiler) | Pixel 6 and later (ODPM power rails) | CPU, GPU, display and radio rails for the whole device, not one app. Other phones only report fuel-gauge charge and current. |
| [MetricKit](https://developer.apple.com/documentation/metrickit.md) | iOS, field data | Daily CPU, GPU and hitch metrics, and `PixelLuminanceMetric` (average pixel luminance on OLED). Xcode Organizer shows fleet energy data after release. |
| `adb shell dumpsys batterystats` | Android | `--reset` before a run, then `adb bugreport` for per-UID estimates. [Battery Historian](https://developer.android.com/studio/profile/battery-historian) is no longer maintained. |
| Scripted 60-minute drain test | Both | The pass/fail measure, below. |

**Drain test.** The app has no network, so the rig can be quiet.

1. Install a release build. Turn on airplane mode, switch Bluetooth, auto-brightness, Low Power Mode and Battery Saver off, and close other apps.
2. Fix the brightness and record it (50% for the typical case, 100% for the worst case). Start between 40% and 80% battery, unplugged, at a steady room temperature.
3. Script an hour of play (the Maestro flows, `adb shell input` taps on Android, XCUITest on iOS) with a steady answer pace: repeated 5-minute Sprints.
4. Record the battery level before and after. On Android also record `dumpsys battery` and `dumpsys batterystats`.
5. Repeat 3 times, plus a baseline hour on the home screen at the same brightness. Subtract the baseline to get the app's own cost. Battery readings resolve to about 1–2%, so use 60-minute runs and divide by 12 for a 5-minute game.
6. Vary one thing per run: theme (Sunny Squares or Lantern Hour), continuous or stepped timer, 60 or 120 Hz, haptics on or off, 50% or 100% brightness, and 2 idle minutes on the results and heat-map screens. The release build ships the adopted settings (Automatic, stepped timer, 60 Hz, no per-key haptic). The other variants are flags in the preview and e2e profiles only, and CI asserts they are absent from production.

Targets (set before any measurement; revise after the first real ones). Model values are shown for comparison.

| Check | Pass if | Model estimate |
| --- | --- | --- |
| Typical game, recent phone, 50% brightness | No more than about 1.5% battery per 5-minute game (18% for the 60-minute run) | 0.6–1.2% |
| Typical game, older LCD phone | No more than 2.0% per 5-minute game (24% per hour) | 1.0–1.7% |
| Worst case, 100% brightness, sound on, recent phone | No more than 3.0% per 5-minute game | 1.2–2.2% |
| Lantern Hour vs Sunny Squares on an OLED phone, 50% brightness | At least 10% lower whole-device power | 28–33% |
| Results, heat-map and paused screens, 2 idle minutes | No live animation or interval; CPU and GPU lanes near the home-screen baseline | Near baseline |
| Pause, background | Keep-awake released; screen can sleep on results and pause | Not modelled |

The hourly figure is the 5-minute figure times 12. A miss on the first row sends the work to the stepped timer and the refresh-rate policy in §12.4 before any other tuning.

### 12.6 Assumptions and unverified items

The per-component watt figures are the weakest part of the estimate. They are engineering ranges anchored to the sources in §12.7, not published per-app numbers.

- **Brightness.** The white-screen brightness at the 50% and 100% slider positions is assumed (about 1,000 nits peak on the iPhone class, 700 on the Android class). It moves the display share more than anything else.
- **Timer animation cost.** No published per-app figure exists for React Native and Reanimated. The anchor is one measurement: 120 Hz cost about 8% of screen-on life on a Galaxy S20 Ultra (10 h 24 m at 60 Hz against 9 h 35 m at 120 Hz; [Ubergizmo](https://ubergizmo.com/2020/06/60hz-vs-120hz-battery-test)).
- **Battery capacity.** iPhone 17 is 3,692 mAh ([MacRumors](https://www.macrumors.com/2025/09/19/iphone-17-and-17-pro-sim-esim-battery-capacities/)), converted at an assumed 3.89 V to about 14.4 Wh. The Android class is an assumed 5,000 mAh at 3.87 V and 95% health; the budget phone is the same cell at 80% health. The tablet's 32.4 Wh is from memory and not verified.
- **Light vs dark.** The model is above Purdue's mixed-app results (§12.3). Real savings may sit nearer the lower end of the 10–30% range.
- **Unverified.** The `CADisableMinimumFrameDuration` behaviour on ProMotion iPhones is from recollection; check it in Xcode. The Android Studio release page lists a newer stable version name that could not be corroborated, so check the version in your install.

### 12.7 Sources

- [Purdue, dark mode battery study (2021)](https://www.purdue.edu/newsroom/releases/2021/Q3/dark-mode-may-not-save-your-phones-battery-life-as-much-as-you-think,-but-there-are-a-few-silver-linings.html)
- [Apple, Measuring your app's power use with Power Profiler](https://developer.apple.com/documentation/xcode/measuring-your-app-s-power-use-with-power-profiler.md)
- [Apple, MetricKit](https://developer.apple.com/documentation/metrickit.md)
- [Android Developers, Power Profiler](https://developer.android.com/studio/profile/power-profiler)
- [Android Developers, Battery Historian](https://developer.android.com/studio/profile/battery-historian)
- [MacRumors, iPhone 17 and 16 battery capacities](https://www.macrumors.com/2025/09/19/iphone-17-and-17-pro-sim-esim-battery-capacities/)
- [Ubergizmo, 60 Hz vs 120 Hz battery test (Galaxy S20 Ultra)](https://ubergizmo.com/2020/06/60hz-vs-120hz-battery-test)
- [Android Studio releases](https://developer.android.com/studio/releases)

## 13. Security and threat model

Source: application-security review of this plan (no code exists yet), as of 2026-12-05. Specific advisories were re-checked against their cited pages on 2026-12-05; §13.4 gives each item's status. This is not legal advice.

### 13.1 Risk rating and summary

**Overall risk: Moderate before the actions in §13.6, Low after them.** Children's data stays on the device, and the app has no network code, accounts or SDKs, so the data itself carries low risk. The real risk is on the developer side and in defaults: the npm supply chain, the build pipeline, signing keys and store accounts (whoever controls these controls the code on children's devices); settings that are wrong by default, such as `expo-audio` adding a microphone permission and background audio; and a parental gate that older children can read. The security work adds about 6 developer-days net (§13.6). It is included in the §15 estimates (P0, P3 and P6).

### 13.2 Assets and trust boundaries

| Asset | Where it lives | Sensitivity |
| --- | --- | --- |
| Children's practice data: nickname (often a real first name), colour, every attempt with timestamps and response times | `mathfacts.db` in the app sandbox, export files, OS device backups | Low–Medium |
| Integrity of that data (progress, game cards) | Same | Medium to users |
| The privacy promise: no network, no microphone, no links out, no SDKs | Merged AndroidManifest, Info.plist, entitlements, privacy manifest, dependency tree | High (compliance) |
| Signing keys and store accounts: Expo/EAS, Apple, Google Play, GitHub, plus the policy domain | EAS credentials, Google Play App Signing, each provider | High |
| Source, lockfile, CI and EAS build workers | GitHub, GitHub Actions, EAS Build | High: this is where dependency code runs |

The trust boundaries that matter:

- **Child and parent area (gate).** The child is curious, holds the unlocked device and can read numbers. Untrusted for settings and destructive actions.
- **Backup file to restore.** The only untrusted structured input: corrupt, hand-edited or from a newer version.
- **App to OS services.** Device backups, logs, crash reports and app-switcher snapshots take data out of the sandbox.
- **App to share sheet.** An export is out of the app's control once shared.
- **Inbound URLs and intents.** Web pages, QR codes and other apps are untrusted.
- **App to network.** Must stay empty at runtime. Android builds other than development lack `INTERNET`; iOS has no OS-level block, so lint and dependency control carry it.
- **npm to build machines to stores to devices.** Over 1,000 transitive packages, config plugins and Babel plugins run with build credentials.

### 13.3 Threat table

L = likelihood over the app's life, I = impact. "Already mitigated?" says what §1–§12 did before A36–A44. The Mitigation column lists the controls adopted in A36–A44.

| Threat | L | I | Already mitigated? | Mitigation |
| --- | --- | --- | --- | --- |
| A compromised npm package runs at install time on the dev machine, CI runner or EAS worker and steals tokens and signing keys, or plants code | Medium | High | Partly: lockfile committed, Drizzle pinned; the dependency audit was scheduled late (P6) and now starts in P0 (A36) | `.npmrc` with `ignore-scripts`, 7-day `min-release-age`, `allow-git=none`, `save-exact`; `npm ci` everywhere including EAS; rebuild only named packages; `npm audit signatures`, osv-scanner, Socket. All in P0 |
| Takeover of the Expo, Apple, Google Play or GitHub account: a malicious build reaches children through a normal update | Low–Medium | High | No | Phishing-resistant MFA; robot token as a GitHub environment secret with a reviewer; EAS secret variables; Play App Signing and an offline keystore copy; managed publishing and manual App Store release; registrar lock on the policy domain |
| Default native config breaks the "no microphone, no network" promise: `expo-audio` adds `RECORD_AUDIO`, a microphone usage string, a media-playback service and the iOS `audio` background mode | High | Medium–High | Partly: `AD_ID` always blocked, `INTERNET` blocked in production only | Turn the `expo-audio` plugin flags off; CI asserts the built artifact's permissions equal an allowlist and Info.plist has no `NS*UsageDescription` or `UIBackgroundModes`; block `INTERNET` in every profile except `development` |
| A child bypasses the parental gate: reading a number in words is a grade-level skill for the older part of the audience, then deletes, exports or restores data | Medium | Medium | Partly: 3 misses start a 30 s cooldown; relocks on background and after 5 min | Escalating persisted cooldown (30 s, 2 min, 10 min); a fresh, longer challenge before destructive actions and export; automatic 24 h undo snapshot; optional parent PIN (client decision) |
| A malformed or hostile backup file causes a crash loop or junk data | Low–Medium | Medium | Partly: format, schema version and rows validated; one transaction | 64 MB cap; strict validation with safe integers and no unknown keys; settings whitelist (never gate state); `config_json` re-validation; foreign-key check; pre-restore snapshot; fast-check fuzzing; startup safe mode |
| CSV formula injection through a nickname opened in Excel or Sheets | Low | Low–Medium | No | Prefix cells starting `= + - @`, tab, CR or LF with `'`; RFC 4180 quoting; reject control characters in nicknames |
| A deep link reaches a parent route, or the gate's `returnTo` leaves the app | Low | Medium | Partly: parent layout redirects to the gate; P3 deep-link test | `app/+native-intent.tsx` rewrites every inbound path to `/` in production; `returnTo` regex allowlist; re-check the guard on focus and timer expiry |
| Network code arrives without `fetch`, or via a dependency; iOS has no OS-level network block | Low (iOS Low–Medium) | High | Partly: lint bans `fetch`, XHR and WebSocket; Android production lacks `INTERNET` | Widen lint to image URIs, download APIs, `useFonts` URLs and `EventSource`; denylist WebView and browser modules; direct-dependency and native-module allowlists; App Privacy Report and proxy zero-traffic run |
| An export file or OS backup carries children's data further than intended | Medium (backups: High by default) | Low–Medium | Partly: gated export; backups disclosed in the policy | Write exports to the cache directory and delete after sharing; Android backup rules include only the SQLite folder and require client-side encryption; WAL checkpoint on background; iOS file-sharing keys absent |
| Child data leaks through release logs or crash-report messages | Medium (logs) / Low (crashes) | Low–Medium | Partly: no crash SDK | `no-console` plus a `log()` wrapper; typed error codes with no user data in `Error` messages |
| GitHub Actions compromise (moved tag, `pull_request_target` plus cache poisoning) | Low–Medium | Medium–High | No | Pin actions to commit SHAs; `permissions: contents: read`; no `pull_request_target`; EAS builds only from protected tags |
| Over-the-air code push would bypass store review | Low | High | Yes: no `expo-updates` (A17) | CI fails if `expo-updates` is in the tree, `updates` or `runtimeVersion` is in config, or `EXUpdates` is in the binary |

### 13.4 Dependency findings

Checked on 2026-12-05 against the cited pages (several were served as stored copies). `npm audit` and osv-scanner could not run, because there is no lockfile yet, so none of this covers transitive dependencies.

| Item | Finding | Affects the plan? | Verification (2026-12-05) |
| --- | --- | --- | --- |
| drizzle-orm, [CVE-2026-39356 / GHSA-gpj5-g38j-94v9](https://advisories.gitlab.com/npm/drizzle-orm/CVE-2026-39356/) | High, CVSS 7.5. SQL injection through unescaped identifiers in `sql.identifier()` and `.as()`. Affects versions before 0.45.2 and 1.0.0-beta.2 up to before 1.0.0-beta.20. Fixed in 0.45.2 and 1.0.0-beta.20. Published 2026-04-08. | The plan said "0.45.x", which includes vulnerable versions. Not exploitable as designed, because no user input reaches identifiers. | Confirmed (ID, severity, affected and fixed versions). Pinned to 0.45.2 or later in §6.2 |
| react-native-worklets, [CVE-2026-97724](https://osv.dev/vulnerability/CVE-2026-97724) | Medium, CVSS 4.0 score 5.3. Prototype-pollution crash in `clonePlainJSObject`; a persisted `__proto__` payload can crash the app on every restart. Fixed in 0.12.2. Published 2026-09-25. | No: the planned 0.13.x is not affected. It still shapes restore validation (reject `__proto__`). | Confirmed. OSV's structured data lists the range as introduced at 0.5.0 while its description says all versions before 0.12.2; this does not change the result for 0.13.x |
| @react-native-community/cli and cli-server-api, [CVE-2025-11953](https://jfrog.com/blog/cve-2025-11953-critical-react-native-community-cli-vulnerability) | Critical, CVSS 9.8. Remote code execution through the Metro dev server. [Fixed in 20.0.0, 19.1.2 and 18.0.1](https://osv.dev/GHSA-399j-vxmf-hjvr). [Exploited in the wild from late December 2025](https://www.securityweek.com/critical-react-native-vulnerability-exploited-in-the-wild/amp/). JFrog says Expo's own CLI is not vulnerable. | Only if a vulnerable copy is in the lockfile. Dev machine risk, which leads to keys. | Confirmed. JFrog states a wider affected range (4.8.0 up to 20.0.0-alpha.2) than OSV (18.0.0 and later), so treat anything below a fixed line as vulnerable |
| expo-audio defaults in [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/audio/) | A configuration risk, not a CVE. With defaults the plugin adds `RECORD_AUDIO`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK` and a media service on Android, and the `audio` background mode and a microphone usage string on iOS. | Yes: contradicts §11.4 ("no audio") and the pause-on-background design. | Confirmed against the SDK 58 docs. Fix: `microphonePermission: false`, `recordAudioAndroid: false`, `enableBackgroundPlayback: false` |
| Other advisories cited | [CVE-2025-30066](https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-github-action-cve-2025-30066) (tj-actions, fixed in v46.0.1); [CVE-2025-55182](https://expo.dev/changelog/mitigating-critical-security-vulnerability-in-react-server-components) (React Server Components; client-only Expo apps not affected); [GHSA-67mh-4wv8-2f99](https://osv.dev/vulnerability/GHSA-67mh-4wv8-2f99) (esbuild 0.24.2 and earlier, dev server, fixed in 0.25.0, Medium 5.3); [CVE-2022-24373](https://osv.dev/vulnerability/CVE-2022-24373) (Reanimated ReDoS, fixed in 2.10.0); [CVE-2025-6965](https://osv.dev/vulnerability/CVE-2025-6965) (SQLite before 3.50.2) | Not exploitable as designed or not in the planned versions | All confirmed. Unverified: that CVE-2025-6965 needs attacker-controlled SQL (the assessment's reasoning), and which SQLite version expo-sqlite bundles |
| drizzle-kit version | The plan's "0.45.x" does not exist for drizzle-kit: its line is 0.31.x (latest listed 0.31.11, 2026-09-21) plus 1.0.0-rc builds. Its dependency `@esbuild-kit/esm-loader` is archived. | Corrected in §6.2 | Confirmed from the [Snyk version list](https://security.snyk.io/package/npm/drizzle-kit/versions?page=1); I did not see the npm registry itself. Archived-dependency claim unverified |
| babel-plugin-inline-import | Needed for Drizzle's Expo migrations setup but missing from the plan. Last release 3.0.0 in June 2018; [Snyk rates it Inactive](https://security.snyk.io/package/npm/babel-plugin-inline-import) with no direct vulnerabilities. | Added to §6.2 (pin exactly, or replace with a small generator script) | Confirmed |
| zustand 5.0.16 | The plan's [GitHub releases](https://github.com/pmndrs/zustand/releases) check shows 5.0.16 as latest (cached 2026-10-29); the assessment's Snyk page lists 5.1.0 (2026-11-06). | Possibly stale | Unverified: recheck at P0 |
| Everything else (Expo SDK packages, react-native-svg 15.16.0, Reanimated 4.7.1, the Expo Google Fonts packages, jest, fast-check, better-sqlite3, eas-cli, Maestro 2.13.0) | The assessment found no direct advisories for these. | None known | Unverified: I did not re-run these lookups. Treat as open until osv-scanner runs on the real lockfile |

### 13.5 The 2025–2026 npm supply-chain context

Between 2025 and 2026, repeated npm incidents showed that one phished maintainer or one install script is enough: chalk and debug (2025-09, a phished maintainer), the Shai-Hulud worms (2025-09 and 2025-11, install-time scripts that harvested tokens), React Native phone-number packages (2026-03) and ChainDrop (2026-08, over 400 packages). Mini Shai-Hulud (2026-05) published malicious versions through legitimate trusted publishing, so valid provenance does not prove a package is safe. These incidents come from the vendor write-ups in the Sources list; I did not re-open them, so treat the details as unverified.

The defences this implies: block install scripts by default with an explicit allowlist; a release-age cooldown of at least 7 days; lockfile, `npm ci` and exact pins; `npm audit signatures` plus a behavioural scanner such as Socket; SHA-pinned, least-privilege CI; no long-lived tokens on developer machines and phishing-resistant MFA; and rotating everything from a clean host if a compromised version was ever installed.

### 13.6 Prioritised security actions

About **7.5 developer-days** in total. About 1.5 d overlaps work the plan already has (the §11.5 permission and native-module checks, the P6 dependency audit script, the airplane-mode E2E), so the **net addition is about 6 developer-days**. §15 adds the net 6 days to the phases as tagged (P0 2 d, P3 1.5 d, P6 2.5 d; phase estimates are whole days) and keeps the 10% contingency separate. The overlap is netted against actions 3, 4 and 10 (0.25, 0.5 and 0.75 d). Actions 1–4 must happen before the first `npm install`. All are adopted as A36–A44 (§1.2).

| # | Action | Milestone | Effort |
| --- | --- | --- | --- |
| 1 | Package-manager hardening: `.npmrc` (`ignore-scripts`, `min-release-age=7`, `allow-git=none`, `save-exact`), `npm ci` everywhere including EAS, named-package rebuild only, commit the lockfile, pin Drizzle and `babel-plugin-inline-import` | P0 | 0.5 d |
| 2 | Account and credential hardening: MFA, robot token as an environment secret, EAS secret variables, Play App Signing and offline keystore copy, managed publishing, registrar lock | P0 (store parts in P8) | 0.5 d |
| 3 | Native permission lockdown: `expo-audio` flags off, extended `blockedPermissions`, `INTERNET` blocked in every non-development profile, explicit `allowBackup`, `addGeneratedScheme: isDev` | P0 | 0.5 d |
| 4 | CI supply-chain and config guardrails (dependency audit moved from P6 to P0): SHA-pinned Actions, osv-scanner, `npm audit signatures`, Socket, Renovate or Dependabot with cooldown, dependency and native-module allowlists, prebuild manifest and plist golden diff, wider lint rules | P0 (lint rules P0–P2) | 1 d |
| 5 | Deep-link lockdown: `+native-intent.tsx`, `returnTo` allowlist, guard re-check, cold and warm Maestro tests | P3 | 0.5 d |
| 6 | Gate hardening: escalating persisted cooldown, re-challenge before destructive actions and export, 24 h undo snapshot, accessibility label check; the optional PIN is a client decision | P3 | 1 d |
| 7 | Restore validator with fast-check fuzzing, corrupt-file corpus, pre-restore snapshot, foreign-key check, startup safe mode, and `UNIQUE (nickname COLLATE NOCASE)` on `profile` | P6 (constraint in P0) | 1.5 d |
| 8 | Export hygiene: CSV formula neutralisation and quoting, cache-directory files with cleanup, export notice, consistent raw-DB recovery export | P6 | 0.5 d |
| 9 | Backup rules: Android `withBackupRules` config plugin, WAL checkpoint on background, iOS file-sharing keys absent, privacy-policy wording incl. inbound support email | P6 | 0.5 d |
| 10 | Release verification gate: artifact permission, plist and entitlement assertions, privacy-report diff, SDK and binary scan, MobSF, zero-network run, log and backup checks | P7 (automation set up in P6) | 1 d |

### 13.7 Plan gaps found, and how each is closed

- **`expo-audio` defaults** (microphone, media foreground service, iOS `audio` background mode) conflicted with §11.3, §11.4 and §11.5. Closed by A38.
- **Permissions were a blocklist** (`AD_ID`, plus `INTERNET` in production) rather than an allowlist asserted on the built artifact, so the `preview` and `e2e` builds differed from what ships. Closed by A38.
- **"Cannot request internet access" holds on Android only.** iOS depends on lint and dependencies, and the lint rule missed image URIs, download APIs, `useFonts` URLs and `EventSource`. Closed by A36 (wider lint, allowlists) and A44 (zero-network run).
- **Supply chain stopped at the lockfile and the Drizzle pin.** The dependency audit was in P6, after six phases of installs, and EAS workers hold signing credentials while running `npm ci`. Closed by A36: the audit and the controls start in P0.
- **No account or credential security plan** (MFA, tokens, keystore copy, publishing controls, policy domain). Closed by A37 (§11.6).
- **Deep links** had a guard and a test but no `+native-intent` lockdown and no `returnTo` validation. Closed by A40.
- **Restore** was specified only as "validates every row", with no size cap, integer safety, settings whitelist, `config_json` re-validation, foreign-key check, pre-restore snapshot or safe mode (closed by A41). **CSV export** had no formula neutralisation, and export file location and cleanup were unspecified (closed by A43).
- **OS backups** were accepted but had no include or exclude rules and no WAL checkpoint (closed by A44). **Logging and crash-report hygiene** is covered by `no-console` and a `log()` wrapper (A36).
- **Gate strength** against 9–12-year-olds was not discussed, and destructive actions had only a hold-to-confirm and no undo. Closed by A39.
- **Schema:** A22's unique nickname was not enforced (no `UNIQUE` constraint). Closed by A42.
- **Versions:** drizzle-orm needed 0.45.2 or later, drizzle-kit has no 0.45.x line and `babel-plugin-inline-import` was unlisted (all corrected in §6.2). The EAS CLI install is still unpinned: pin it in P0 (Maestro is pinned at 2.13.0).
- **Privacy policy** had no wording on exports that parents email to support; §11.4 now has it, to confirm with counsel. COPPA's written security programme applies only to operators that collect children's personal information; this section can serve as a lightweight equivalent, and counsel should confirm.

### 13.8 Verification plan (once code exists)

- **Dependencies, every PR and nightly.** `npm ci` with `ignore-scripts`, then `npm rebuild better-sqlite3` in the test job only. `osv-scanner scan source -r .` (fail on High or Critical in runtime dependencies) and `npm audit --omit=dev --audit-level=high`. `npm audit signatures`. Socket on every lockfile change. Dependabot or Renovate with a cooldown, also covering `github-actions`. A lockfile lint (registry URLs only, `sha512` on every entry) and a direct-dependency allowlist diff. `npm explain` must show `@react-native-community/cli-server-api`, `react-server-dom-webpack` and `esbuild` absent or fixed.
- **Manifest and Info.plist allowlist, every build.** After `npx expo prebuild --clean` and on the built artifacts. Android: permissions equal `VIBRATE` plus AndroidX's `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (and `INTERNET` only in `development`); not debuggable; no cleartext; only the launcher activity exported; every FileProvider `exported=false`. iOS: no `NS*UsageDescription`, no `UIBackgroundModes`, no `NSAllowsArbitraryLoads`, no file-sharing keys, no frame-rate override key (A32); entitlements empty of iCloud, app groups, push and associated domains.
- **Privacy manifest.** Generate the Xcode privacy report from the release archive; expect no tracking and no collected data types; check required-reason API codes; commit it as a golden file and diff each release.
- **SDK scan, each release candidate.** Autolinking list, `Podfile.lock` and the Gradle release classpath against the approved native modules; fail on analytics, ads or crash SDK names; string-scan the binary; check Play Console SDK insights.
- **MobSF** (self-hosted) on the release AAB and IPA. Act on exported components, backup and debug flags, cleartext and secrets. Document and accept the expected findings (no certificate pinning, no root detection, Hermes bytecode).
- **Zero-network proof.** iOS App Privacy Report plus a proxied mitmproxy run through the full Maestro suite, export and restore; the Android airplane-mode flow (§14.3, flow 7).
- **Manual export and restore review.** Exports exist only in the cache directory and are gone after sharing. Open the CSV in Excel, LibreOffice and Sheets with nicknames such as `=1+1` and `@SUM(1)`: all must show as text. Run a corrupt-file corpus (0 bytes, 200 MB, deep nesting, `1e400`, `__proto__` keys, bidi nicknames, duplicate IDs, a score mismatch): each is rejected with no change and no crash. Then export, delete all, restore, relaunch and open every card and fact map.
- **Gate, links, logs, backups.** Deep-link tests with the app cold and warm; cooldown escalation survives a kill; no nicknames in `logcat` or Console.app; `adb shell bmgr backupnow` includes only the SQLite folder.
- **Accounts, quarterly and before each release.** MFA on all four accounts; review store user lists; rotate the App Store Connect key and `EXPO_TOKEN`; test restoring the keystore copy; check domain auto-renew and registrar lock.

### 13.9 Sources

Opened for the checks in §13.4 on 2026-12-05:

- [Drizzle ORM CVE-2026-39356 (GitLab Advisory DB)](https://advisories.gitlab.com/npm/drizzle-orm/CVE-2026-39356/)
- [react-native-worklets CVE-2026-97724 (OSV)](https://osv.dev/vulnerability/CVE-2026-97724)
- [CVE-2025-11953 React Native CLI (JFrog)](https://jfrog.com/blog/cve-2025-11953-critical-react-native-community-cli-vulnerability), [GHSA-399j-vxmf-hjvr (OSV)](https://osv.dev/GHSA-399j-vxmf-hjvr), [exploited in the wild (SecurityWeek)](https://www.securityweek.com/critical-react-native-vulnerability-exploited-in-the-wild/amp/)
- [expo-audio, SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/audio/)
- [tj-actions CVE-2025-30066 (CISA)](https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-github-action-cve-2025-30066)
- [Expo and React Server Components CVEs](https://expo.dev/changelog/mitigating-critical-security-vulnerability-in-react-server-components)
- [CVE-2025-6965 (OSV)](https://osv.dev/vulnerability/CVE-2025-6965), [GHSA-67mh-4wv8-2f99 (OSV)](https://osv.dev/vulnerability/GHSA-67mh-4wv8-2f99), [CVE-2022-24373 (OSV)](https://osv.dev/vulnerability/CVE-2022-24373)
- Snyk: [drizzle-kit versions](https://security.snyk.io/package/npm/drizzle-kit/versions?page=1), [babel-plugin-inline-import](https://security.snyk.io/package/npm/babel-plugin-inline-import); [Zustand releases](https://github.com/pmndrs/zustand/releases)

Cited by the security review, not re-opened here (unverified):

- Incidents: [chalk/debug (The Register)](https://www.theregister.com/2025/09/08/dev_falls_for_phishing_email), [Shai-Hulud (Unit 42)](https://unit42.paloaltonetworks.com/npm-supply-chain-attack/), [GlassWorm React Native packages (Aikido)](https://aikido.dev/blog/glassworm-strikes-react-packages-phone-numbers), [Mini Shai-Hulud (Socket)](https://socket.dev/blog/npm-invalidates-tokens-mini-shai-hulud), [Phantom Gyp (Snyk)](https://snyk.io/blog/node-gyp-supply-chain-compromise-self-propagating-npm-worm-binding-gyp/), [ChainDrop (Microsoft)](https://www.microsoft.com/en-us/security/blog/2026/08/04/chaindrop-supply-chain-compromise-anatomy-self-propagating-worm/)
- Defences: [npm min-release-age (Socket)](https://socket.dev/blog/npm-introduces-minimumreleaseage-and-bulk-oidc-configuration), [pnpm 11 defaults](https://pnpm.io/blog/releases/11.0), [Renovate minimum release age](https://docs.renovatebot.com/key-concepts/minimum-release-age/)
- Platform: [Expo app config](https://docs.expo.dev/versions/latest/config/app/), [expo-router native intent](https://docs.expo.dev/router/advanced/native-intent/), [expo-dev-client](https://docs.expo.dev/versions/v58.0.0/sdk/dev-client/), [Android Auto Backup](https://developer.android.com/identity/data/autobackup), [OWASP CSV Injection](https://owasp.org/www-community/attacks/CSV_Injection), [Apple App Privacy Report](https://support.apple.com/102188)
- Reviewer's full assessment: `/home/claude/plan/threat-assessment.md`

## 14. Testing strategy

### 14.1 Layers

| Layer | Tooling | Runs | Share of effort |
| --- | --- | --- | --- |
| Engine unit and property tests | Jest (Node env), fast-check | Every push | Highest: every rule lives here |
| SQL integration tests | Jest + better-sqlite3 running the same migration SQL | Every push | Q1–Q8, constraints, cascades |
| Component tests | jest-expo + React Native Testing Library | Every push | Keypad, variants, results, gate, setup |
| Theme tests | Jest (contrast, registry, fonts) | Every push | All four themes |
| End-to-end | Maestro CLI (2.13.0) on iOS simulator and Android emulator, plus one physical device each | Nightly and per release candidate | 7 core flows |
| Manual device and accessibility passes | Device matrix, VoiceOver, TalkBack | Phases 5 and 7, each release | Checklists |
| Playtesting with children | In person, TestFlight or Play internal builds | End of Phase 2 and Phase 7 | Two rounds |

### 14.2 Engine unit tests

| Area | Cases |
| --- | --- |
| Scoring | Table of outcome → points; score = 3 × right − wrong; negative totals; accuracy, and "—" when right + wrong = 0 |
| Keypad entry | Max 3 digits; a leading 0 is replaced; backspace on empty is a no-op; ✓ ignored while empty |
| Sprint | Ends at exactly D of game time; the problem on screen is dropped and not persisted; the clock rests during feedback; the under-0.5 s rule; a ✓ stamped after the end is ignored; a late WAKE never extends the game |
| Countdown | Exactly 20 scored problems; timeout at L gives `timed_out`, 0 points, partial entry discarded, reveal shown; the timer restarts per problem |
| Versus | NPC events applied up to 300 s in order; an NPC problem finishing after 300 s is dropped; NPC rests during feedback and pause; win, loss and tie |
| Pause | The problem on screen is voided and its fact returns to the bag; resume goes through the countdown; a total pause of 10:00 is allowed but 10:00.001 abandons; a negative wall delta counts as 0; a double PAUSE is a no-op; the startup sweep marks `in_progress` games as `killed` |
| Generator | For all 15 operation subsets: pool size (169 / 169 / 169 / 156 summed); one bag cycle holds each fact exactly once; no immediate repeat across 50 refills (fast-check over seeds); − and ÷ answers within 0–12, never negative, ÷ divisor ≥ 1, dividend = divisor × quotient; `makeFact` round-trips row and col; the same seed gives the same sequence; child input does not change the NPC stream |
| Adaptive practice | Time pipeline (400 ms floor, after-countdown rows, MAD cut-off, typing correction, pace normalisation); score and buckets; selector rules (repeat window, twins, warm-up, retry, confidence run, hard cap, controller, coverage floor); Off reproduces the bag; determinism; plus the simulated-learner suite (§4.9) |
| NPC | Φ and Φ⁻¹ against reference values (1e-12); preset μ matches §5.3 to ±1e-4; custom μ − ln A constant; invalid configs rejected; the Monte Carlo acceptance suite (§5.5) |
| Familiarity | `classifyCell`: n = 0 and 2 → not tried; n = 3 with 1 miss → unreliable; n = 5 with 1 miss → known; n = 10 with 2 misses → known, with 3 → unreliable; band edges at 1999 / 2000 / 2999 / 3000 / 4999 / 5000 / 7999 / 8000 ms; ÷ row 0 → n/a |
| Config and records | `configKey` ignores the order operations were picked in; custom NPC formatting; rules version present; record states first, new\_record, matched, none |
| Replay | A recorded event script and seed reproduce the final state byte for byte |
| Display timing | Next-visible-change delay (A33): for any remaining time the delay is 1–1000 ms and lands exactly on the next second boundary (fast-check); the stepped-timer fraction falls monotonically from 1 to 0 and yields 4–10 steps a second for totals of 180–600 s; a timer that fires late never changes engine state; a Sprint played on the fake clock creates no interval |

### 14.3 SQL, component and end-to-end tests

- **SQL** (better-sqlite3 in Node, same migration files). Confirm the SQLite version bundled with expo-sqlite also supports window functions; any SQLite at 3.25 or later does.
  - Q8 median with odd and even counts; the last-10 window ignores older attempts; abandoned-game attempts are included; profiles are isolated from each other.
  - Q5 ignores in-progress, abandoned and the current game. Q6 best-so-far. Q2 bins, including "ran out".
  - CHECK constraints reject ÷ row 0 and bad outcomes. Deleting a profile cascades.
  - The A23 invariant: `game.score = SUM(attempt.points)` for completed games.
  - Q9 gives the same n, n\_right and median as Q8 for every cell; Q10 returns the newest 200 right answers through `attempt_pace`.
  - Nicknames (A42): `UNIQUE (nickname COLLATE NOCASE)` rejects "maya" when "Maya" exists and allows it after "Maya" is deleted. `theme_pref` defaults to `'auto'`, and `light_theme` rejects `lanternHour`.
- **Components.**
  - Keypad behaviour and labels.
  - Each variant component renders for each of the four themes (a loop over `themeOrder`).
  - Timer accessibility labels.
  - Stepped timer (A31): over a 10 s fake-timer run of a Sprint, the progress value updates 4–10 times a second. The Bar and Ring timers animate `transform` or `strokeDashoffset` and never `width`. Pause clears the step timeout. Countdown's timer may animate continuously.
  - Display timers (A33): the m:ss readout updates once a second, at the second boundary; `jest.getTimerCount()` stays at 1 or below during play and no `setInterval` is created.
  - Haptics (A34): key presses call no haptic; correct and time-up call the lightest impact; a wrong answer calls none; `haptics_on` off silences all of them.
  - Refresh rate (A32): the play layout requests 60 Hz when the countdown starts and releases the request on pause and on results (mocked `frame-rate` module).
  - The results screen from a fixture database (record badge text for every `record_state`).
  - Heat-map legend and cell labels.
  - Gate (A39): a wrong entry gives a new challenge. Three wrong entries start a 30 s cooldown, the next three 2 min, and the next three and every later round 10 min (fake timers). The escalation and the end time survive an app restart (state read back from `app_setting`); a clock set back shows the full cooldown; a correct entry clears it.
  - Step-up challenge (A39): Delete all, Restore, Delete profile, Reset and Export each ask a six-digit challenge even when the gate is unlocked, and passing it allows one action only.
  - `returnTo` allowlist (A40): accepts parent routes and rejects `//host`, `http://…`, `/gate`, `/play/1` and paths containing `..`.
  - Setup validation: ranges, and operations never empty.
  - The theme picker updates context. Automatic (A35): dark gives Lantern Hour; light or an unknown scheme gives the profile's `light_theme`; a fixed theme ignores the device appearance; a change of appearance during a game takes effect only after the results screen; the Light look row writes `light_theme` and picking a fixed theme does not.
- **End to end (Maestro).** An `e2e` EAS profile sets `EXPO_PUBLIC_E2E=1`, which enables a 10× time scale and fixed seeds. CI asserts that production builds lack this flag.
  1. First run: gate, create profile, save a Sprint card, play, results, progress, fact map.
  2. Countdown left unanswered: 20 timeouts, then "ran out" rows in results.
  3. Versus on hard: scoreboard updates while idle; the result screen shows a loss or tie.
  4. Background and foreground mid-game: paused overlay, resume countdown, new problem; pause cap reached with the accelerated clock.
  5. Theme switch: the play screen renders in all four themes (screenshots kept for visual review).
  6. Data: the step-up challenge before export, restore and reset; export JSON (share sheet opens), reset the child, Undo last change, restore.
  7. Offline: the whole of flow 1 in airplane mode on a production-like Android build without `INTERNET`.
- **Device matrix.** iPhone SE (3rd gen), a current 6.1" iPhone, iPad (10th gen), a low-end Android (2–3 GB RAM, Android 8–10), a mid-range Android (Android 15–16), and an Android tablet.
- **Performance budgets.** Cold start under 2.5 s on the low-end Android. Key-press visual response under 50 ms. Fact map open under 300 ms. No dropped frames in the timer animation.
- **Power and battery.** Release-build checks on real devices as in §12.5: a scripted 60-minute airplane-mode drain test at fixed brightness against the §12.5 targets (about 1.5% battery per 5-minute game on a recent phone at 50% brightness), and a 2-minute idle check that results, heat-map and paused screens run no animation or interval. The idle check can also be a component test that asserts no live Reanimated animation or interval on those routes. The adopted changes have their own checks: the Sprint timer steps 4–10 times a second and animates no width (component tests above); the built Info.plist lacks the frame-rate override key; an Android 11+ device reports a 60 Hz request during play; and the drain test compares the shipped settings with the continuous, 120 Hz and per-key haptic variants.
- **Security.** Checks from §13.8:
  - Dependency audit in CI: osv-scanner, `npm audit`, the signature check, Socket and the lockfile lint (A36).
  - Permission allowlist (A38): `scripts/check-permissions` runs on the prebuild output and on the built AAB and IPA. Its own tests feed it fixture manifests and plists that add `RECORD_AUDIO`, `INTERNET` in a non-development profile, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `NSMicrophoneUsageDescription`, `UIBackgroundModes` or `CADisableMinimumFrameDuration`; each must fail, and the real build must pass.
  - The native-module and SDK scan, and the check that `expo-updates` is absent.
  - Restore (A41): a corrupt-file corpus (0 bytes, 64 MB + 1, nesting deeper than 8, `1e400`, `__proto__` keys, bidi and zero-width nicknames, duplicate IDs, a nickname that differs only in case, unknown keys, a score mismatch, a `config_key` mismatch, gate keys in settings), each rejected with the database unchanged. A fast-check property: any generated valid backup survives export, restore and export again unchanged, and mutated JSON never crashes the validator or changes state.
  - CSV (A43): unit tests for formula escaping with nicknames starting `=`, `+`, `-`, `@`, tab, CR and LF, and with commas, quotes and newlines. An RFC 4180 parser reads back the original text, preceded by `'` where needed, and numeric columns such as a points value of -1 are not prefixed.
  - Gate and links: the lockout and `returnTo` component tests above, and Maestro tests for deep links from a cold and a warm start and for a lockout that survives killing the app.

**Diagnostics pipeline (A45, §6.13).**

- **Scrubbing.** A fast-check property test fills the database with marker nicknames (including bidi, zero-width and emoji strings), card IDs, answers and settings, raises every error class, and asserts that no stored event and no report contains a marker. The scrubber rejects any field outside the schema, any free text including `Error.message`, any path or URI, and any identifier; typed errors keep only their `code`. Fixture events carrying a nickname in a message, a file path in a frame and a device name in a context are dropped, and `dropped` counts them.
- **Log caps.** 201 distinct events leave 200; events over 256 KB trigger eviction of the oldest; the same fingerprint merges into one row with a count and first and last seen; rows older than 30 days are removed (fake clock); a failing write keeps the event in memory and counts it in `dropped`; Clear and Delete all empty `diagnostics.db`; `diagnostics.db` is absent from the Android backup rules.
- **Capture.** An injected throw, an unhandled rejection and a render error each reach the log once and scrubbed; the global handler calls the previous handler with `isFatal` kept; a handler that itself throws never reaches the app; each typed database error maps to its code.
- **Native module, next-launch parsing.** Fixture MetricKit payloads (crash, hang, CPU exception, disk-write exception) and fixture `ApplicationExitInfo` records (crash, native crash, ANR, low memory, permission change) parse into scrubbed events with the right class and code, and malformed or empty payloads are ignored without a crash. On a physical iPhone and Android phone, a forced native crash and a forced ANR appear in the log after the next launch; Android 10 and older record only the clean-exit marker.
- **Dev-in-production detectors.** Each detector fires on a fixture (`__DEV__` true, E2E flag on, debuggable build, provenance mismatch, permission drift) and stays silent on a production build.
- **Report export.** The report built from a database full of marker nicknames contains none of them and no identifier; it is written to the cache directory, shown to the parent before sending, deleted after sharing, and unreachable without the gate (Maestro: the Diagnostics screen redirects to the gate when locked).
- **Release gate.** The CI checks behind "did a dev error sneak into production?" (`__DEV__` and E2E flag off, no dev client, the permission allowlist, build provenance) each have a failing fixture.

### 14.4 Playtesting with children

|  | Round 1 (end of Phase 2) | Round 2 (Phase 7) |
| --- | --- | --- |
| Who | 3–4 children aged 6–10, parent present | 5–8 children across 6–10, plus their parents |
| Build | Sunny Squares only (Automatic resolves to it until P5), all three modes | All four themes, release candidate |
| Questions | Do they find ✓ and Skip? Is −1 upsetting? Does the timer cause stress? Can they read every problem? | Theme preference and calm vs. agitated behaviour. Does easy Versus feel beatable? Can a parent set up a game unaided in under 2 minutes? Can a parent name 3 facts to practise from the fact map? Does Gentle practice feel too hard or too easy? |
| Output | Findings log with severity, fed into Phase 3–5 work | Findings log; fixes in Phase 7 or documented deferrals |

Ethics and logistics: written parental consent, no face or voice recordings, anonymised notes, a child may stop at any time, builds only through TestFlight or Play internal testing. Results feed open questions 4 and 6.

## 15. Milestones

The estimate is 58 developer-days (about 11.6 weeks full-time for one developer), or about 13 weeks with a 10% contingency of 6 days (10% of 58 is 5.8, rounded up to 6; 64 days, about 12.8 weeks). The total includes 6.5 days for the approved security and power decisions (A31–A44) and 7 days for the approved error diagnostics (A45), each shown below the phase table. Store review time and the Google Play closed test run in parallel from Phase 5. The dates below assume an example start on Monday 2027-01-04.

```mermaid
gantt
    title Solo build plan, 58 dev-days (example start 2027-01-04)
    dateFormat YYYY-MM-DD
    excludes weekends
    axisFormat %d %b
    section Build
    P0 Setup and foundations          :p0, 2027-01-04, 5d
    P1 Engine and NPC                 :p1, after p0, 10d
    P2 Play UI                        :p2, after p1, 8d
    P3 Parent area and setup          :p3, after p2, 8d
    P4 Results, history, fact maps    :p4, after p3, 6d
    P5 Themes and accessibility       :p5, after p4, 7d
    P6 Data and compliance            :p6, after p5, 7d
    P7 QA, E2E, playtest 2, polish    :p7, after p6, 5d
    P8 Store submission               :p8, after p7, 2d
    section Gates
    Playtest round 1                  :milestone, m1, after p2, 0d
    Play closed test, 14 calendar days :crit, ct, after p5, 10d
    Contingency                       :cont, after p8, 6d
```

| Phase | Estimate | Deliverables | Acceptance criteria |
| --- | --- | --- | --- |
| P0 Setup and foundations | 5 d | Expo SDK 58 project (TypeScript strict); EAS development builds for iOS and Android; expo-router skeleton with every route stubbed; SQLite + Drizzle with migration 0001 (all tables in §7); `themes.ts` copied in, with ThemeProvider and fonts; ESLint boundaries and network ban; Jest + CI; `app.config.ts` permissions and privacy-manifest stub; package-manager hardening and SHA-pinned CI with the dependency audit, moved here from P6 (A36); expo-audio plugin options and the permission allowlist check (A38); the nickname UNIQUE constraint, the auto theme default and light\_theme in migration 0001 (A35, A42); the account and credential plan (A37, §11.6) | Dev build runs on a physical iPhone and Android phone; CI green; every stub route reachable; tables exist after first launch; switching `theme_pref` changes a stub screen; CI fails when a permission outside the allowlist is added (fixture test); npm ci runs with scripts disabled; a second profile whose nickname differs only in case is rejected |
| P1 Engine and NPC | 10 d | `rng`, `facts`, `bag`, `scoring`, `config` / `configKey`, the `step` reducer for all three modes including pause and cap, NPC (Φ, Φ⁻¹, calibration, sampler, scheduler), `classifyCell`, histogram bins, display-timing helpers (§6.9), adaptive selector (factStats, tiers, controller, guardrails; §4); diagnostics core (A45, §6.13): typed error codes, the event schema and allowlist scrubber, fingerprinting and the capped log logic (1 d) | All §14.2 tests pass; Monte Carlo suite under 10 s; simulated-learner suite (§4.9) under 20 s; ≥ 95% line coverage in `src/engine`; replay determinism test passes; the scrubber's marker-nickname property test and the log-cap tests pass (§14.3) |
| P2 Play UI | 8 d | Play screen for all three modes in Sunny Squares variants (bar, digitSquares, chunkyRounded keys, counter and starPath progress, hop feedback, wobblyGrid background, doodles); countdown, feedback, pause overlay; AppState handling; keep-awake; session store and effects; attempt and game persistence; startup sweep; temporary dev setup screen; stepped Sprint and Versus timers on transform, and next-visible-change display timers (A31, A33); the Android 60 Hz request module (A32); diagnostics capture points: the global handler, rejection tracking, root and route error boundaries, typed-error adapters and the dev-in-production self-check (A45, 1 d); playtest round 1 | All modes playable end to end on both platforms; background → paused → resume works; `game.score = SUM(points)` in the database; timer display within 100 ms of the engine over a 10-min Sprint; the Sprint timer steps 4–10 times a second and animates no width; play requests 60 Hz on an Android 11+ device; an injected throw, rejection and render error each reach the log, scrubbed; round 1 findings logged |
| P3 Parent area and setup | 8 d | Welcome, gate, dashboard, profile add/edit/delete (nickname, colour, glyph, sound, haptics), game setup per mode with the operations picker and custom NPC, Practice focus control, game cards, child home, profile picker; fact-stats load at game start (Q9, Q10); gate hardening: escalating persisted cooldown, six-digit step-up challenge and 24 h undo snapshot (A39); +native-intent.tsx and the returnTo allowlist (A40); the /parent/diagnostics screen with view details, send a report through the share sheet and clear (A45, 1 d) | Every parent route redirects to the gate when locked (deep-link test); setup enforces all ranges and non-empty operations; saved cards start games without the gate; config keys stable across app restarts and distinct per Practice focus; stats load in under 150 ms on the low-end Android; the 30 s, 2 min and 10 min cooldowns survive killing the app; Delete all, Restore, Delete profile, Reset and Export ask the step-up challenge; deep links from a cold and a warm start land on the profile picker; the Diagnostics screen sits behind the gate and shows the exact payload before anything is sent |
| P4 Results, history, fact maps | 6 d | Results screen (record states, counts, accuracy, histogram, slowest 10, missed list); progress screen (per-mode charts, totals, game list); fact maps for four operations with the cell detail sheet and list view; SQL test harness | SQL tests pass; results match the engine for scripted games; fact map opens in under 300 ms on the low-end Android; every cell status visible on fixture data |
| P5 Themes and accessibility | 7 d | Every variant from §9.3 for Squared Paper, Cairn and Lantern Hour (pebbles and ring timers, stoneSlot and pill, square / pebble / circle keys, pebblePath, heat-cell shapes, pencil / settle / fade, grid background, opponent badges); theme picker with Automatic as the default and the Light look row (A35); sound sets and haptics; reduce motion; screen-reader labels and announcements; Dynamic Type; contrast test; TestFlight external testing and the Play closed test started; the local diagnostics Expo module: MetricKit on iOS, ApplicationExitInfo on Android 11+, the clean-exit marker, and the permission-drift and build-provenance checks (A45, 2 d) | Contrast test green, or designer sign-off on the two flagged tokens; VoiceOver and TalkBack users can finish a game and read results; reduce motion removes all movement; dim-room review of Lantern Hour done; closed test running with the required testers; a forced native crash and a forced ANR on a physical device each appear in the log after the next launch |
| P6 Data and compliance | 7 d | JSON export and restore with the validator, fuzz suite and safe mode (A41); CSV export with formula escaping and cache-directory files (A43); Android backup rules and WAL checkpoint (A44); reset child and delete all; privacy policy (in-app and hosted); store listing drafts; App Privacy and Data safety answers; release verification automation: artifact permission and plist assertions, privacy-report diff, SDK scan (A44; the dependency audit now runs from P0); diagnostics hardening: report export hygiene, backup exclusion of diagnostics.db, the privacy-policy sentence, dSYM, R8 mapping and source-map retention, and a triage runbook (A45, 2 d) | Export → delete all → restore gives identical Q1–Q8 results on a fixture; production Android build requests no `INTERNET` or `AD_ID`; full flow works in airplane mode; client has approved the privacy policy; the corrupt-file corpus is rejected with no change; CSV nicknames such as =1+1 open as text; backup rules include only the SQLite folder; a diagnostics report built from a database full of marker nicknames contains none of them, and diagnostics.db is excluded from backups |
| P7 QA, E2E, playtest 2, polish | 5 d | Seven Maestro flows; device-matrix pass; performance pass; playtest round 2 and fixes; bug bash; scripted 60-minute drain test (§12.5); the release verification gate run (A44) | All Maestro flows green on the simulator, the emulator and one physical device each; no open P1 or P2 bugs; round 2 findings fixed or deferred with a reason; the §12.5 drain-test targets are met, or each miss is logged with a fix or a client-approved exception |
| P8 Store submission | 2 d (+ review) | Production builds; the store-side account steps (managed publishing, manual App Store release; §11.6); EAS Submit; App Store Connect (Kids Category, age band, privacy label, review notes, iPhone and iPad screenshots); Play Console (target audience, Families, Data safety, content rating, production release after the closed test) | Both builds submitted; review questions answered within a day; phased release configured |

The approved decisions (A31–A44) add 6.5 developer-days: 6 for security, net of the 1.5 days that overlap work the plan already had (§13.6), and 0.5 for the Android refresh-rate request. Estimates are whole days, so the 6.5 days round to 7 across four phases. The stepped timer, the display timers, Automatic as the default and the removal of per-key haptics replace existing work and add no time.

| Phase | Added work | Exact | In the estimate |
| --- | --- | --- | --- |
| P0 | Package-manager hardening 0.5 (A36); account and credential plan 0.5 (A37); permission allowlist 0.25 (A38); supply-chain CI and audit 0.5 (A36); nickname constraint and validator 0.25 (A42) | 2.0 d | +2 d (3 to 5) |
| P2 | Android 60 Hz request module and device check (A32) | 0.5 d | +1 d (6 to 7) |
| P3 | Deep-link lockdown 0.5 (A40); gate hardening and undo snapshot 1.0 (A39) | 1.5 d | +2 d (5 to 7) |
| P6 | Restore validation and fuzzing 1.25 (A41); export hygiene 0.5 (A43); backup rules 0.5 (A44); release verification automation 0.25 (A44) | 2.5 d | +2 d (3 to 5) |
| Total |  | 6.5 d | +7 d (44 to 51) |

The approved error diagnostics (A45, §6.13) add 7 developer-days, split as in the options paper: shared pipeline 4.5, native module 2, symbol upload and triage runbook 0.5. Each phase takes whole days, so no rounding is needed. Part of this work overlaps checks the plan already has (the A38 and A44 build checks, the A43 cache-and-delete rule for shared files); the client approved the full 7 days, and the overlap stays in as slack.

| Phase | Added work | Exact | In the estimate |
| --- | --- | --- | --- |
| P1 | Event schema, allowlist scrubber, fingerprinting and capped log logic | 1.0 d | +1 d (9 to 10) |
| P2 | Capture points: global handler, rejection tracking, error boundaries, typed-error adapters, dev-in-production self-check | 1.0 d | +1 d (7 to 8) |
| P3 | Parent Diagnostics screen: view, send report, clear | 1.0 d | +1 d (7 to 8) |
| P5 | Local Expo module: MetricKit, ApplicationExitInfo, clean-exit marker, drift and provenance checks | 2.0 d | +2 d (5 to 7) |
| P6 | Report export hygiene, backup exclusion, privacy-policy sentence and manifest check 1.5; dSYM, R8 mapping and source-map retention and the triage runbook 0.5 | 2.0 d | +2 d (5 to 7) |
| Total |  | 7.0 d | +7 d (51 to 58) |

## 16. Risks and open questions

### 16.1 Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Library churn: SDK 58 and RN 0.88 are new; Reanimated and SVG must pair with them; Drizzle 1.0 is still a release candidate | Medium | Medium | Install native packages with `npx expo install`; commit the lockfile; pin Drizzle exactly; upgrade only between phases; keep the `user_version` migration fallback (§6.7) |
| Kids Category rejection (gate judged too easy, a stray link-out, privacy manifest gaps) | Medium | High | Follow guidelines 1.3 and 5.1.4 line by line (§11.2); no links anywhere in the child area; review notes explain the gate; inspect the merged privacy manifest |
| Google Play closed-testing rule delays production (new personal accounts) | Medium | High | Start the closed test in Phase 5 with enough testers, or publish from an organization account; verify the current rule at account setup |
| Timer errors under backgrounding, calls or UI jank | Medium | High | Timestamps only; the engine decides from `now`; scripted fake-clock tests; device tests with calls, notifications and lock screen |
| NPC presets feel unfair: hard scores about 443 points per 5 min, out of reach for most children | High | Medium | Presets kept as specified; plain-language descriptions in setup; recommend Easy first; playtest; client decides on tuning (open question 4) |
| Fact maps fill slowly: 663 cells × 3 attempts ≈ 2,000 answers before a full map | High | Medium | Friendly "not yet tried" style; per-operation tabs; parents can narrow operations; adaptive practice rehearses each new fact twice in its first game, so it gets a map colour after one game (§4.7) |
| Response time includes typing, so 3-digit products look slower | Medium | Low | Documented in the fact-map help; generous bands; the selector already corrects for typing (§4.2); the map could adopt the same correction later (open question 6) |
| Adaptive practice feels too hard, or introduces new facts slowly for a child who misses many | Medium | Medium | Target band, guardrails and coverage floor (§4.4, §4.7); Off on any card; simulated-learner suite (§4.9); playtest round 2 checks Gentle; parameters in one table |
| Theme scope: 9 variant components with 28 implementations across 4 themes | Medium | Medium | Sunny Squares end to end first (P2), others in P5; one props interface per component; designer signs off on screenshots, not pixel diffs |
| Accessibility gaps in the custom keypad and charts | Medium | Medium | Labels written with the components; table alternatives for charts; manual passes in P5 and P7 |
| Low-end Android performance (169 cells, `boxShadow`) | Medium | Medium | Memoised cells; profile in P4; offset-View fallback for shadows on Android 7–8 |
| Data loss with no cloud copy | Medium | Medium | Attempts written immediately; WAL; export and restore; OS backups described in the policy |
| Compliance drift if a later version adds networking | Low | High | Lint ban and the CI permission allowlist (A38); any network feature requires a COPPA and store review first |
| Lantern Hour's pure-white unreliable cells glare | Medium | Low | Dim-room review in P5; a token-only fix if needed |

### 16.2 Open questions for the client

1. **Assumptions.** Please confirm the assumptions in §1.2, especially A2 (children replay saved game cards without the gate), A4 (the clock rests during feedback), A7 (paused or quit games are not scored), A13 (record wording) and A15 (the number-in-words gate).
2. **Age bands.** Which Apple Kids band, and which Google target ages? Recommendation: Apple 6–8; Google 6–8 and 9–12.
3. **Running score.** Show it during Sprint and Countdown (A3), or only at the end, as the spec's wording could mean?
4. **NPC presets.** Keep them exactly as specified, or tune after playtesting? Hard is likely unbeatable for most children.
5. **Practice focus.** Confirm adaptive practice as in §4: Gentle by default in every mode, Versus included; 85% target success (80–90%) on Gentle and 80% (75–85%) on Strong; Off as the uniform bag (A25–A29).
6. **Familiarity bands.** Should the 2 / 3 / 5 / 8 s bands be the same for every age and operation, or adjust (for example by age, or by number of answer digits)?
7. **Play limits.** Does the parent want a daily play limit? Reminders would need notifications; the recommendation is no.
8. **Restore.** Include restore from backup in v1 (A21), or export only?
9. **Publishing details.** App name and branding, the privacy-policy host and contact email, and the developer account type (personal or organization), which affects the Play closed-testing rule.
10. **Languages.** Which languages after English, in what order? The gate's number words need localising.
11. **iPad landscape.** Is iPad landscape needed, or is portrait-only acceptable (A19)?
12. **Pebble timer (designer).** How many pebbles for long clocks in Sprint and Versus? Proposal: 10 pebbles, each a tenth of the total.
13. **Lantern Hour unreliable cells (designer).** Keep pure white as the spec says, or soften to the theme's text colour?
14. **Sunny Squares timer (designer).** Raise the timer-bar contrast (outline or darker `progressFill`)?
15. **Opponent name.** "Computer" in three themes and "Owl" in Lantern Hour: keep these, or use one friendly name everywhere?
16. **Error telemetry.** Resolved on 2026-12-06: v1 adopts O1, store-native crash data plus local diagnostics with no network (A45, §6.13). Network telemetry is deferred (A46, question 17).
17. **Later: productization — network telemetry.** Not built in v1 (A46). The client's answers to the options paper's decision questions (2026-12-06) are recorded as direction for the productization plan:
    1. The store version sends data over the network only if the parent consents.
    2. Consent is asked once, in the gated parent area.
    3. No device identifier of any kind.
    4. Sentry is used nowhere, not even in development builds.
    5. AWS data is used for alarms only. AWS account administration is to be discussed later.
    6. A firewall (WAF) comes later.
    7. 7 days are added to the plan (this is O1, built in v1: §6.13, §15).
    8. No legal review now; it will be reviewed later.

## Sources

Pages opened on 2026-12-05 for the version and policy facts above:

- [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58)
- [Expo SDK 58 reference (versions, minimum OS, toolchain)](https://docs.expo.dev/versions/v58.0.0/)
- [React Native Reanimated releases](https://github.com/software-mansion/react-native-reanimated/releases)
- [react-native-svg releases](https://github.com/software-mansion/react-native-svg/releases)
- [Zustand releases](https://github.com/pmndrs/zustand/releases)
- [Drizzle ORM latest releases](https://orm.drizzle.team/docs/latest-releases)
- [Maestro releases](https://github.com/mobile-dev-inc/maestro/releases)
- [Apple: Design safe and age-appropriate experiences (Kids)](https://developer.apple.com/kids/)
- [Apple App Review Guidelines (1.3, 5.1.1, 5.1.4)](https://developer.apple.com/app-store/review/guidelines/)
- [Google Play Families policy](https://support.google.com/googleplay/android-developer/answer/9893335)
- [Finnegan: COPPA's amended Rule is now in full effect](https://www.finnegan.com/en/insights/articles/coppas-amended-rule-is-now-in-full-effect-what-operators-need-to-know.html)
- Internal: `/home/claude/plan/tech-options.md`, `/home/claude/ui-options/themes.ts`, `/home/claude/ui-options/ui_directions.html`

Research behind adaptive practice (§4.1), opened on 2026-12-05:

- [Wilson, Shenhav, Straccia & Cohen (2019), The Eighty Five Percent Rule for optimal learning, Nature Communications 10:4646](https://pmc.ncbi.nlm.nih.gov/articles/PMC6831579)
- [Tucker & Burns (2016), Helping students remember what they learn, NASP Communiqué 44(6)](https://nj.dyslexiaida.org/wp-content/uploads/sites/18/2025/10/Tucker-and-Burns-CQ_44_6.pdf)
- [Comparing the effects of incremental rehearsal and traditional drill on retention of mathematics facts (School Psychology 34(5), 2019)](https://pubmed.ncbi.nlm.nih.gov/31045406/)
- [Kupzyk, Daly & Andersen (2011), A comparison of two flash-card methods for improving sight-word reading, JABA 44(4)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3251281/)
- [Cepeda, Pashler, Vul, Wixted & Rohrer (2006), Distributed practice in verbal recall tasks, Psychological Bulletin 132(3)](https://pubmed.ncbi.nlm.nih.gov/16719566/)
- [Rohrer, Dedrick & Burgess (2014), The benefit of interleaved mathematics practice is not limited to superficially similar kinds of problems, Psychonomic Bulletin & Review 21(5)](https://link.springer.com/article/10.3758/s13423-014-0588-3)
