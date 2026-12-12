# v0.2 sign-off (Increment 2)

For the parent to tick on the phone with the v0.2 preview build installed (EAS `a3c17397`). Play as the child would. Mark each line `[x]` when it behaves as described, or write what you saw instead. The v0.1 sheet (`docs/SIGNOFF-v0.1.md`) is still open: do it in the same session, on this build.

- **Build:** v0.2.0, Android preview `a3c17397-54fc-4127-b565-67024b801fb0`
- **Phone:**
- **Signed off by:**
- **Date:**

## 1. Install and offline

- [ ] Install over v0.1 (`adb install -r`): profiles, saved setups and history are still there.
- [ ] Airplane mode on and Wi-Fi off: one Gentle Sprint, one Off Countdown and one Custom Versus game each play from start to results. Nothing asks for network access or any permission.

## 2. Practice focus

- [ ] New setups show **Practice focus** with Gentle chosen, and a plain line under each choice. The child never sees this control.
- [ ] A Gentle Sprint plays normally: the first problems feel easy, a missed fact comes back a few problems later, and every chosen operation appears.
- [ ] A setup saved in v0.1 still plays the v0.1 way (Off) and keeps its best score.
- [ ] Gentle and Off versions of the same setup keep separate best scores.

## 3. Fact maps

- [ ] **Fact maps** on the child's home opens the map. The tabs + − × ÷ switch operations.
- [ ] Facts you've played show up. Often-wrong facts are hatched, untried facts have a dashed outline, and ÷ 0 is one "not used" band.
- [ ] Tapping a fact shows "a × b = c", its status in words, "Right n of the last m tries" and the last tries as ✓ ✕ ↷ ⏱.
- [ ] **Show as list** sits above the map and lists often-wrong facts first.
- [ ] From results, **Fact map** opens on that game's operation.
- [ ] The map opens quickly (aim: under 0.3 s on the slowest phone; note what you see).

## 4. Charts and progress

- [ ] Results show "Time per problem". **Show as table** gives the same numbers as text.
- [ ] Progress shows the points line with ★ at records, the right/skipped/wrong bars, lifetime totals, and (on Versus) won/lost/tie counts.
- [ ] With more than one setup for a mode, the setup chips filter the list and the charts.
- [ ] Nothing on these screens moves or flashes when you aren't touching it.

## 5. Custom opponent

- [ ] Versus setup offers **Custom** with accuracy, skips and average time. The "slowest" line and the description update as you change them.
- [ ] A Custom game plays, and its card and history read like "Versus · Custom 90 % right, 20 % skips, 2.5 s".

## 6. Problem line

- [ ] + and ×, and − and ÷, are easy to tell apart at a glance.
- [ ] With the phone's largest font size, "144 ÷ 12 =" fits on one line without "…" (Countdown, ÷ only, if it comes up).

## 7. Data export

- [ ] **Data** on the parent dashboard opens the export section with a short note that the file leaves the app once shared.
- [ ] **Export backup (JSON)** asks for the six-digit check first. After one export, a second one asks again.
- [ ] The share sheet opens with `mathfacts-backup-YYYY-MM-DD.json`. Saving to Files or Drive works.
- [ ] Known issue: after the share sheet you may land on the parental gate. Note whether that's acceptable.

## Increment 3 plan (about days 15–25, v0.3)

- `/inc3-00-kickoff`
- `/inc3-01-themes-and-picker`: Lantern Hour and the other themes, with a theme picker.
- `/inc3-02-sound`: calm sound effects, which also checks playback with `WAKE_LOCK` blocked.
- `/inc3-03-accessibility`: screen-reader pass, including the time announcement.
- `/inc3-04-diagnostics`: on-device diagnostics and a parent-sent report.
- `/inc3-05-native-modules`.
- `/inc3-06-release-v0.3`.

**Human tasks:**
- Create the Google Play Console account so the 14-day closed test can start.
- Finish Apple enrollment for the first iOS build.

## Sign-off

- [ ] I've checked the lines above. v0.2 is accepted, apart from anything I noted.
