# Release notes

## v0.1.0 (Increment 1)

A calm, fully offline math-facts game for one family's phones: a parent sets up a game behind a parental gate, the child plays on a custom keypad, and every attempt is stored on the phone.

- **Date:** 2026-12-09 (Android preview build; iOS deferred)
- **Version:** 0.1.0 (Android versionCode 1)
- **Build:** EAS preview `31be8491-3964-4787-9920-8a5da4106f29`, internal distribution. Supersedes `a6cdc456`, which still carried `WAKE_LOCK`.
- **Platforms:** Android (tested on a Pixel 11 Pro, Android 17). iOS is waiting on Apple Developer enrollment.

### What's in v0.1

**Modes**
- **Sprint:** 3–10 minutes, in 1-minute steps; as many problems as you can.
- **Countdown:** 20 problems, each with its own 2–20 s timer; timeouts show the answer.
- **Versus:** a computer opponent at Easy, Medium or Hard. The scoreboard reads "You 24 · Computer 21", and the leader gets the accent pill plus a chevron, never colour alone.

**Rules and scoring**
- +3 for a right answer, −1 for a wrong one, 0 for a skip or a timeout. The score is shown as you play.
- Game time runs only while a problem is on screen (A4). The 3-2-1 and feedback holds don't count.
- **Pause:** leaving the app, the notification shade or Android Back pauses the game and voids the problem on screen. Resume restarts with 3-2-1 and a new problem.
- **Pause cap:** a pause longer than 10 minutes ends the game unscored.
- **Interruptions:** killing the app mid-game marks the game abandoned and keeps its attempts.

**Records**
- Best score per setup, with "New record · Best was 41", "Matched your best", "First score for these settings" and "Best is 63".

**Play screen**
- **Keypad:** fixed 1–9 / ⌫ 0 ✓ that never moves.
- **Skip:** a raised button with ↷, separate from the keypad.
- **Feedback:** neutral, e.g. "Answer: 56 · −1", with the answer shown large after a miss.
- **Timers:** a stepped timer bar and an m:ss readout; Countdown shows "Problem 8 of 20" on a star path.

**Theme**
- Sunny Squares, the default.
- Large-text support: parent screens scale to 2×; play numerals are capped at 1.3×.

**Parent area**
- **Parental gate:** multiplication question, escalating cooldown that survives a restart.
- **Profiles:** nicknames validated, duplicates refused.
- **Setup:** saved game cards and "Play again".

**Results and history**
- **Results:** points with a true minus sign, record badge, ✓ / ↷ / ✕ counts with "n ran out", accuracy (or "—"), slowest 10, skipped-or-wrong list, and a one-time note the first time a score goes below zero.
- **History:** per-mode tabs of completed games, each opening its results.

**Feel**
- Haptics only for a correct answer and for time up, and only if the profile allows them.
- Keep-awake only while playing.

**Privacy and security**
- No network access, by construction:
  - no network code;
  - no `INTERNET` permission in the built app;
  - no analytics, ads, crash reporters or update SDKs.
- Built-app permission allowlist: `VIBRATE` plus AndroidX's own dynamic-receiver permission, checked on the APK itself (`check-permissions --apk`).
- Supply-chain controls:
  - a 7-day release-age rule, exact pins, and `npm ci` everywhere;
  - lockfile and dependency allowlist checks;
  - `npm audit` and signature checks in CI.

### Known issues

- **Not yet checked on a phone:** the airplane-mode run (device check 21) and the parent sign-off on this build are deferred to the first phone session (developer approved 2026-12-11). The APK passed the built-artifact permission check: no `INTERNET` or network-state permissions.
- **iOS:** no build yet; every iOS device check is deferred until Apple enrollment completes.
- **Leader pill corners:** the fix for occasional square corners on the Versus leader pill (#33) couldn't be reproduced on demand; watch for it in Versus.
- **Screen readers:** no once-a-minute time announcement in Sprint and Versus yet (i3-03). Problems and feedback are announced.
- **Expo updates:** newer Expo patches (expo 58.1.2 and others) are waiting out the 7-day release-age rule.
- **Bundled module:** `expo-audio` brings AndroidX Media3, including an HTTP data source, into the app. It can't reach the network because the app has no `INTERNET` permission. Sound itself arrives in Increment 3.

### Deferred to later increments

| Item | Where |
| --- | --- |
| Operator legibility (+ vs ×, − vs ÷), playtest finding 6 | Increment 2 |
| Slower right after a miss, playtest finding 4 | i2-01 adaptive practice |
| Option to hide the computer's score in Versus, playtest finding 7 | Client decision at i2-00 kickoff |
| Low-end Android key response (device check 15) | i4-04 device matrix |
| All iOS device checks | First iOS build |
| Screen-reader time announcement | i3-03 accessibility |
| Playback without `WAKE_LOCK` | i3-02 sound |

### Review

- **Release review of `main`** by the test-and-security reviewer at a8aba8b: merge, no blockers.
- **Engine coverage:** 100% lines.
- **Tests:** 851 component and engine tests, 69 SQL tests, 111 script tests.
