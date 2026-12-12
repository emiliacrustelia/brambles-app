# Release notes

## v0.2.0 (Increment 2)

v0.1 plus practice that adapts to the child, fact maps, progress charts, a custom computer opponent and a parent data export. Still fully offline.

- **Date:** 2026-12-11 (Android preview build; iOS deferred)
- **Version:** 0.2.0 (Android versionCode 1)
- **Build:** EAS preview `a3c17397-54fc-4127-b565-67024b801fb0`, internal distribution. APK SHA-256 `2bf94cf09eb0a8a195c2662bab9bbb0ae28ab5705adb90551344260aed4ed3fc`.
- **Artifact check:** `check-permissions --apk` passes on the APK. Permissions are `VIBRATE` and AndroidX's dynamic-receiver permission only; the app isn't debuggable and has no cleartext traffic. The expo-sharing and expo-file-system FileProviders are `exported=false`.
- **Platforms:** Android. iOS is still waiting on Apple Developer enrollment.

### What's new in v0.2

**Practice focus (adaptive practice)**
- The setup screen has a parent-only **Practice focus** control with three choices:
  - **Gentle** (the default for new setups) aims for about 85% right.
  - **Strong** aims for about 80% right.
  - **Off** is the v0.1 shuffle.
- On Gentle and Strong, each next fact is picked by need. A game starts with a few easy facts, brings missed facts back a few problems later, gives a run of easier facts after two misses, and still covers every fact the child chose.
- Setups saved in v0.1 stay on Off, so their records are unchanged. Each focus has its own records.

**Fact maps**
- A 13 × 13 map for each operation shows which facts are quick, slower, often wrong or not tried yet.
- Every status has its own shape (hatching for "often wrong", a dashed outline for "not tried"), so it never depends on colour alone. ÷ 0 shows as one "not used" band.
- Tap a fact for its details, for example "7 × 8 = 56 · Right 6 of the last 9 tries · usually 2.4 s", with the last 10 tries as ✓ ✕ ↷ ⏱.
- **Show as list** puts often-wrong facts first, then the slowest, then the ones not tried.
- "Quick" depends on the answer's size: answers 0–9 use 2 / 3 / 5 / 8 s, and answers of 10 or more get 50% longer.
- Open it from the child's home (**Fact maps**) or from results (**Fact map**, which opens on that game's operation).

**Charts**
- **Results:** a "Time per problem" histogram. Wrong answers are hatched and skips are dotted; Countdown adds a "ran out" bar.
- **Progress:**
  - a points line with the best-so-far line and ★ at each record;
  - right/skipped/wrong bars per game;
  - lifetime totals;
  - Versus won/lost/tie counts;
  - chips to filter by setup.
- Every chart has a spoken summary and a **Show as table** view. Nothing animates.

**Custom computer opponent**
- Versus has a fourth opponent, **Custom**, with three settings: accuracy (0–100%), skips (0–100%) and average time (1–10 s). The screen also shows its slowest time and a plain description.
- Each set of custom values keeps its own records.

**Data export (parent area)**
- **Data → Export backup (JSON)** sits behind the six-digit check, and one pass allows one export.
- The file is written to the app's temporary folder, handed to the share sheet, and deleted when the sheet closes. Leftovers are cleaned up at the next launch.
- The backup includes profiles, saved setups, games and attempts, but never the parental-gate state. Restoring a backup arrives in Increment 4.

**Play screen**
- The operator in each problem is drawn as a bold symbol with extra space around it, so + and × and − and ÷ are easier to tell apart (playtest finding 6). The screen reader still says "56 divided by 8".

### Known issues

- **Not yet checked on a phone:**
  - the v0.1 airplane-mode run and sign-off;
  - "144 ÷ 12 =" on a narrow phone with large text;
  - how fast the fact map opens on a low-end phone;
  - an export on Android.
  These move to the first phone session.
- **Export on Android:** the share sheet sends the app to the background, which locks the parent area. When you come back you land on the parental gate and won't see the "done" message, but the export still finishes and the temporary file is deleted.
- **Fact map cells** are smaller than the usual 48 pt touch size so 13 columns fit. **Show as list** (shown above the map) has full-size rows.
- **Adaptive practice tuning:** in simulations, success sometimes lands a few points away from the targets above, depending on the child, and a beginner's hardest facts may not appear for a long time. This will be tuned with real play data in playtest round 2.
- **iOS:** still no build.
- **Google Play closed test:** not started, because there's no Play Console account yet (deferred 2026-12-11). Its 14 days start when the account and the closed track exist.
- Still open from v0.1:
  - the leader-pill corners check;
  - the screen-reader time announcement (i3-03);
  - Expo patches waiting out the 7-day rule.

### Deferred to later increments

| Item | Where |
| --- | --- |
| Slower right after a miss (playtest finding 4) | Playtest round 2 |
| Option to hide the computer's score in Versus (playtest finding 7) | Playtest round 2 |
| Adaptive-practice calibration (success targets, beginner coverage) | Playtest round 2 |
| Review follow-ups: snapshot load order, export log codes, fact-map wording for 1–2 tries | Increment 3 |
| CSV export, restore, reset and delete | Increment 4 |
| Google Play closed test | When the Play Console account exists |
| All iOS device checks | First iOS build |

### Review

- **Release review of `main`** by the test-and-security reviewer at 6e8dddc: OK to tag, no blockers.
  - `npm audit`: no high or critical advisories; signatures verified.
  - Permission checks pass for the development, preview and production builds.
  - No new dependencies since v0.1.0.
  - Contract changes C5, C7 and C8 v2, each with a changelog row.
- **Engine coverage:** 99.8% lines.
- **Tests:** 1,105 component and engine tests, 95 SQL tests, 111 script tests.
- **PRs:**
  - #38: contracts
  - #39: custom opponent
  - #40: operator symbols
  - #41: charts
  - #42: fact maps
  - #43: export
  - #44: adaptive practice
  - #46: release fixes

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
