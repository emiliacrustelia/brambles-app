# Daily 10-minute on-device smoke test

Run it once a day from day 4 on, on at least one phone (alternate iPhone and Android), with the newest build. Log the result in the smoke-test table in `docs/PROGRESS.md`. Anything that fails becomes the first task of the next session.

Use a `preview` build in airplane mode when one exists; a development build needs the network for Metro.

## Core (every day, about 6 minutes)

1. Launch from cold. The profile picker (or the only child's home) appears; nothing asks for any permission.
2. Open a saved game card as the child (no gate). The 3-2-1 countdown runs.
3. Answer 5 problems: one right (calm +3), one wrong ("Answer: n", −1, no red, no shake), one Skip (0). The keypad keeps 3 digits at most; ✓ is disabled while empty.
4. Press the Home button (or lock the phone) mid-problem, come back: the Paused overlay shows; Resume runs 3-2-1 and shows a new problem.
5. Let the game finish: results show points, the record badge text, counts and accuracy.
6. Kill the app mid-game, relaunch: no crash; that game is not scored (abandoned).

## Rotate one extra block each day (about 4 minutes)

- **Countdown:** leave 3 problems unanswered; each times out with "Answer: n" and shows as "ran out" in results.
- **Versus (easy):** idle for 20 s; the computer's score still moves; the leader has the chevron.
- **Gate:** three wrong entries start the 30 s cooldown; kill and relaunch; the cooldown is still running.
- **Parent:** create a profile with a duplicate nickname in different case; it is refused. Save a new card; it appears on the child's home.
- **Interruptions:** pull down Control Centre or the notification shade mid-problem; the game pauses.
- **Increment extras:** the new features of the current increment (fact maps, charts, themes, sound, export…).

## Record

`| date | build (profile, version) | device | pass/fail | issues |`
