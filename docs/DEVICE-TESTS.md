# Device tests (step 06)

Real-phone checks for interruptions, timers and the screen (PLAN §2.5, §6.9, §6.11, §15 P2, §16.1 "Timer errors under backgrounding, calls or UI jank"). The human operates the phone; the agent records results and investigates failures with the development build's logs and the on-device database.

Run on one iPhone and one Android phone with the newest build. A row passes only when the expected result is seen on that platform. A failure gets a `fix/06-<topic>` branch with a regression test before the fix; timer, pause and session fixes need `human-reviewed`. A row that cannot run yet gets a dated deferral the human approves (see "Deferrals").

How to check the database after a run: `adb exec-out run-as com.example.mathfacts cat files/SQLite/mathfacts.db > /tmp/x.db` (plus `-wal`), then `SELECT id, status, abandon_reason, score FROM game ORDER BY id DESC LIMIT 3;`.

**Game-time check (row 14).** For a completed Sprint, the wall-clock length of the game should equal the game time plus the time outside game time: the 3-2-1 (3 s at the start and after each resume), the feedback holds and any pauses (A4, §2.1, §2.7). Replace `:id` with the game's id and `1200` with the theme's `wrongAnswerHoldMs` (Sunny Squares: 1200):

```sql
SELECT g.id,
       g.ended_at - g.started_at                                   AS wall_ms,
       g.game_ms,
       3000 + SUM(a.outcome = 'right') * 400
            + SUM(a.outcome <> 'right') * 1200 + g.paused_ms       AS outside_game_ms,
       (g.ended_at - g.started_at) - g.game_ms
         - (3000 + SUM(a.outcome = 'right') * 400
                 + SUM(a.outcome <> 'right') * 1200 + g.paused_ms) AS gap_ms
FROM game g JOIN attempt a ON a.game_id = g.id
WHERE g.id = :id GROUP BY g.id;
```

`gap_ms` is the time not accounted for. A healthy game shows a small fixed startup offset: tapping the card, saving the new game and opening the play screen before the first 3-2-1 (about 0.6–0.8 s on a Pixel 11 Pro: 726 ms for a 3-minute Sprint, and 645 ms for a 4-minute Sprint after subtracting its one resume). Subtract 3 000 ms per resume. Drift would make the gap grow with game length, so compare a 3-minute and a 10-minute game. Do not use a stopwatch against the readout.

## Builds and devices

| Platform | Build (profile, id, JS commit) | Device | OS |
| --- | --- | --- | --- |
| Android | development b681df5f (Metro over USB) | Pixel 11 Pro | Android 17 |
| Android | preview (to build; airplane mode) | Pixel 11 Pro | Android 17 |
| iOS | not available (Apple enrollment blocked) | — | — |

## Checklist

Columns: **A** = Android result, **I** = iOS result (`pass`, `fail → fix/06-…`, `n/a`, `deferred`).

| # | Case | Steps | Expected | A | I |
| --- | --- | --- | --- | --- | --- |
| 1 | Home button mid-problem | Type one digit, press Home, reopen | Paused overlay; the problem is gone (voided, not in `attempt`); Resume → 3-2-1 → a new problem | pass | deferred |
| 2 | App switcher mid-problem | Open the switcher, return | As 1 | pass | deferred |
| 3 | Lock screen mid-problem | Press power, unlock | As 1; keep-awake released while paused | pass | deferred |
| 4 | Incoming call | Call the phone mid-problem (iOS: `inactive`) | Paused as soon as the call screen shows; nothing resumes after the call | pass | deferred |
| 5 | Control Centre / notification shade | Pull it down mid-problem | Paused | pass | deferred |
| 6 | Assistant | Long-press power / say the wake word | Paused | pass | deferred |
| 7 | Rotation | Turn the phone sideways on play, results and parent screens (auto-rotate on) | Stays portrait everywhere | pass | deferred |
| 8 | Font scale 200% | System font size to largest; open parent home, setup, settings, results | Parent text grows (up to 2×) without clipping or overlap; play numerals and keypad digits grow at most 1.3×; keypad, Skip and ✓ stay in place | fixed (#28, 4d64e43; verified on the emulator) | deferred |
| 9 | Pause cap | Pause, lock the phone for 10:30 (screen off), unlock | Before Resume: "This game was paused for a long time, so it won't be scored"; OK → home with the abandoned notice; game `abandoned` / `pause_cap` | pass | deferred |
| 10 | Pause just under the cap | Pause for 9:30, Resume | 3-2-1, then a new problem; game continues | pass | deferred |
| 11 | Killed during the 3-2-1 | Start a game, swipe the app away during 3-2-1, relaunch | No crash; game `abandoned` / `killed`; no attempts | pass | deferred |
| 12 | Killed while answering | Answer 3, swipe away mid-problem, relaunch | No crash; game `abandoned` / `killed`; the 3 attempts kept | pass | deferred |
| 13 | Killed during feedback | Swipe away right after ✓ | As 12; the answered attempt is kept | pass | deferred |
| 14 | 10-minute Sprint timer (game time, not wall-clock time) | Sprint 10 min. Answer normally. Watch the readout and bar while a problem is on screen, and during the feedback after an answer. Do **not** compare the readout with a stopwatch: under A4 the game clock stops during the 3-2-1, during feedback (0.4 s after a right answer, the theme's `wrongAnswerHoldMs` after wrong, skipped or timed-out) and while paused, so a 10-minute Sprint takes longer than 10 minutes of wall-clock time (about 11 minutes at a steady pace). To check the clock, play to the end and run the "Game-time check" query below | While a problem is on screen, m:ss changes once a second and the bar moves in small steps (4–10 a second), never jumping back. Both stand still during feedback and resume from the same value. The game ends at 0:00. The query's `gap_ms`, after subtracting 3 000 ms per resume, is between 0 and 1 000 ms, about the same for a 3-minute and a 10-minute game (drift would grow with length; within 100 ms of the engine is also covered on the fake clock by `PlayScreen.longrun.test.tsx`) | pass | deferred |
| 15 | Key response | Tap keys quickly on the slowest phone available | Each press shows within 50 ms (no visible lag); no dropped digits; no timer stutter | deferred | deferred |
| 16 | Keep-awake in play | Display sleep set to 30 s; play for 2 min without touching the screen except to answer every ~40 s | Screen never dims or sleeps during the 3-2-1 or play | pass | deferred |
| 17 | Sleep allowed elsewhere | Same setting; leave results, the pause screen and child home for 1 min | Screen sleeps normally | pass | deferred |
| 18 | Android Back in play | Press Back (or the back gesture) mid-problem | Paused overlay; the app does not leave play | pass | n/a |
| 19 | iOS swipe-back in play | Swipe from the left edge mid-problem | Nothing happens (gesture disabled in play) | n/a | deferred |
| 20 | Versus layout | Play Versus for 30 s | Timer bar keeps the full top-bar width; scoreboard row below it with the leader pill and chevron; nothing overlaps | pass | deferred |
| 21 | Airplane mode (preview build) | Turn on airplane mode, cold launch, play one game of each mode | Everything works; nothing asks for the network or any permission | pass (dev build); preview build moved to step 07 | deferred |

## Results log

| Date | Build | Device | Rows run | Failures (branch) | Notes |
| --- | --- | --- | --- | --- | --- |
| 2026-12-08 | development b681df5f, JS at main 6328fcf (Metro over USB) | Pixel 11 Pro, Android 17 | 1–7 | none | Operated by the developer; all seven passed |
| 2026-12-08 | development b681df5f, JS at main 6328fcf (Metro over USB) | Pixel 11 Pro, Android 17 | 9–11, 13 | none | DB checked: game 16 `pause_cap` after a 9:30 pause that resumed, then a 10:30 pause (the cap sums pauses); game 17 `killed` with 0 attempts (during the 3-2-1); game 20 `killed` with its one answer kept (kill right after ✓). Row 8 not run (needs a phone or emulator whose font size can be changed); row 12 pending confirmation |
| 2026-12-08 | development, JS at main 6328fcf | Pixel 11 Pro, Android 17 | 12 (rerun) | none | 2 answered, killed during the 3rd: game 19 `killed` with both answers kept |
| 2026-12-08 | development, JS at main 6328fcf | Android emulator (sdk_gphone64, Android 17, 1280×2856), font scale 2.0 | 8 | #28 (4d64e43) | Run on the emulator by the developer's choice (same Android version; font scaling is framework behaviour). Words broke mid-word in the segmented controls ("Countdo / wn", setup and history) and the results counts ("Accurac / y"). Play numerals, keypad, Skip and ✓ capped and unmoved; gate, parent home, settings, edit child, child home, history list, results lists and pause overlay fine. Side findings: the profile heart drew as a red emoji (fixed on the same branch); the Versus leader pill sometimes renders with square corners at any font size (cosmetic, follow-up). After the fix: options stack and counts wrap 2×2 at 200%, unchanged at 100% |
| 2026-12-08 | development, JS at fix/06-font-scale | Pixel 11 Pro, Android 17 | 14 | none (row rewritten) | Developer saw the readout at 5:00 with about 5:30 on a stopwatch. Not drift: the game clock stops during the 3-2-1 and feedback holds by design (A4, kept by the developer). Game 23 (10-min Sprint) up to its 83rd answer: 277.8 s game time + 3.0 s 3-2-1 + 82 × 0.4 s + 1 × 1.2 s = 314.8 s expected, 314.7 s measured. Row 14 now checks game time with the query instead of a stopwatch |
| 2026-12-08 | development, JS at fix/06-font-scale | Pixel 11 Pro, Android 17 | 15–18, 20, 21 | none | 15: no low-end Android available; keys pressed as fast as possible on the Pixel showed no lag (deferred for a low-end device). 16, 17, 18, 20 pass. 21: airplane mode on the development build (Metro reaches the phone over USB, which airplane mode does not cut); everything worked and nothing asked for a permission. To be rerun on the preview build together with the Gradle-merged permission check (`WAKE_LOCK`, `CHANGE_WIFI_MULTICAST_STATE`) |

## Deferrals

| Date | Rows | Platform | Until | Reason | Approved by |
| --- | --- | --- | --- | --- | --- |
| 2026-12-08 | all | iOS | First iOS build (Apple enrollment) | No iPhone build yet: Apple Developer enrollment is blocked on identity verification (PROGRESS.md scope slips, 2026-12-06) | Developer, 2026-12-08 |
| 2026-12-08 | 15 | Android | A low-end Android phone is available (latest the device matrix, i4-04) | Only one phone (Pixel 11 Pro); no lag seen there | Developer, 2026-12-08 |
| 2026-12-09 | 21 | Android | Step 07 (`/inc1-07-release-v0.1`): its offline check and built-artifact permission check run on the v0.1 preview build | Dev build passed but reaches Metro over USB; one preview build after the step-07 fixes covers both | Developer, 2026-12-09 |
| 2026-12-11 | 21 | Android | The first phone session after v0.1 (preview build 31be8491, together with `docs/SIGNOFF-v0.1.md`) | No phone available; the APK passed the built-artifact permission check (no `INTERNET`, no network-state permissions), so the offline run confirms behaviour rather than permissions. Increment 2 starts without it | Developer, 2026-12-11 |
