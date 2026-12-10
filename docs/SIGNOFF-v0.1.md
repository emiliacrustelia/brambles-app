# v0.1 sign-off (Increment 1)

For the parent to tick on the phone with the v0.1 preview build installed (EAS `31be8491`). Play as the child would. Mark each line `[x]` when it behaves as described, or write what you saw instead.

- **Build:** v0.1.0, Android preview `31be8491-3964-4787-9920-8a5da4106f29`
- **Phone:** Pixel 11 Pro, Android 17
- **Signed off by:**
- **Date:**

## 1. Offline (airplane mode, device check 21)

- [ ] Airplane mode on and Wi-Fi off. Close the app fully, then open it fresh: it starts normally.
- [ ] One game each of Sprint, Countdown and Versus plays from start to results.
- [ ] Nothing asks for network access or any permission.

## 2. Parent area

- [ ] **Parental gate:** a wrong answer starts a cooldown; a right answer opens the parent area; Cancel goes back.
- [ ] **Profiles:** add a child profile. A duplicate nickname (any capitalisation) is refused.
- [ ] **Setup and saved cards:** set up a Sprint, a Countdown and a Versus game. The cards appear on the child's home, and "Play again" repeats the last setup.

## 3. Playing

- [ ] **Countdown and timing:** every game starts with 3-2-1. The timer bar steps smoothly, and the m:ss readout changes on the second.
- [ ] **Keypad:** 1–9 / ⌫ 0 ✓ stays in the same place throughout. ✓ is easy to find even before you type.
- [ ] **Skip:** the ↷ Skip button is easy to see and costs nothing.
- [ ] **Feedback:** a right answer shows "+3". A wrong answer, skip or timeout shows "Answer: n" with the answer large, and nothing on the screen jumps.
- [ ] **Score:** a wrong answer takes 1 point; a skip takes none. The first time a game ends below zero, results explain this once.
- [ ] **Versus:** "You · Computer" scores update, including while the child is thinking. The leader has the coloured pill with rounded corners and a chevron.
- [ ] **Pause:** Home, the app switcher, the notification shade and Android Back all pause the game. Resume runs 3-2-1 with a new problem.
- [ ] **Pause cap:** paused for more than 10 minutes, the game says it won't be scored.
- [ ] **Screen:** it doesn't sleep during play, and it can sleep on results and on the pause screen.
- [ ] **Haptics:** a light buzz for a right answer and for time up only, and none when haptics are off in the profile.

## 4. Results and history

- [ ] **Results:** points, the record badge ("New record · Best was …", "Matched your best", "First score for these settings" or "Best is …"), the ✓ / ↷ / ✕ counts with "n ran out", accuracy, slowest 10, and the skipped-or-wrong list.
- [ ] **Records:** playing the same setup twice gives the correct record badge.
- [ ] **History:** Progress shows the Sprint, Countdown and Versus tabs. Each game opens its results with Back only.
- [ ] **Interrupted games:** killing the app mid-game leaves no crash on the next launch, and the child's home shows a one-time notice about the interrupted game.

## 5. Look and feel

- [ ] **Calm:** no red timers, no flashing, no confetti. Wording is neutral ("Computer got more points this time").
- [ ] **Large text:** at the largest system text size, parent screens stay readable without clipped words, and play numbers grow only a little.

## Not in v0.1 (agreed slips)

- **iOS:** waiting on Apple enrollment; every iOS device check follows the first iOS build.
- **Low-end Android check** (device check 15): i4-04 device matrix.
- **Playtest round 1 findings for Increment 2:**
  - operator legibility (+ vs ×, − vs ÷);
  - slower right after a miss (adaptive practice, i2-01);
  - an option to hide the computer's score in Versus (your decision at kickoff).
- **Screen-reader time announcement:** i3-03.
- **Sound:** Increment 3, which also confirms playback works with `WAKE_LOCK` blocked.

## Increment 2 plan (days 8–14, v0.2)

- `/inc2-00-kickoff`: confirm scope and the open client decisions, including the hidden computer score.
- `/inc2-01-adaptive-practice`: a gentle and a strong focus on weak facts.
- `/inc2-02-fact-maps`: per-operation fact heat maps.
- `/inc2-03-charts`: progress charts.
- `/inc2-04-custom-npc`: a custom computer opponent.
- `/inc2-05-json-export`: parent data export.
- `/inc2-06-release-v0.2`.

**Human task for Increment 2:** invite Google Play closed testers (the closed test starts in Increment 2).

## Sign-off

- [ ] I've checked the lines above. v0.1 is accepted, apart from anything I noted.
