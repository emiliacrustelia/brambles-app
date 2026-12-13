# v0.3 sign-off (Increment 3)

For the parent to tick on the phone with the v0.3 preview build installed. Play as the child would. Mark each line `[x]` when it behaves as described, or write what you saw instead. The v0.1 and v0.2 sheets (`docs/SIGNOFF-v0.1.md`, `docs/SIGNOFF-v0.2.md`) are still open: do them in the same session, on this build.

- **Build:** v0.3.0, Android preview `4d61785d-0e6b-444e-81cc-8b0381980285` (APK SHA-256 `9a7454f0ad17eaa8…`, full value in `docs/RELEASE-NOTES.md`)
- **Phone:**
- **Signed off by:**
- **Date:**

## 1. Install and offline

- [ ] Install over v0.2 (`adb install -r`): profiles, saved setups, history and fact maps are still there.
- [ ] Airplane mode on and Wi-Fi off: one game of each mode plays from start to results. Nothing asks for network access or any permission.

## 2. Themes

- [ ] **Themes** on the child's home shows Automatic and four themes, each with a small preview.
- [ ] Picking Squared Paper, Cairn and Lantern Hour in turn changes the child's home, setup, play, results, progress and fact maps. Nothing is left in the old theme.
- [ ] In every theme, the keypad, Skip and ✓ are in the same place on the screen.
- [ ] With Automatic chosen and the phone in dark mode, the app switches to Lantern Hour; back in light mode, it returns to the light look chosen under Automatic.
- [ ] With a fixed theme chosen, the Automatic card doesn't say "Right now".
- [ ] A game started in one theme keeps it to the end, even if the phone switches dark mode mid-game.
- [ ] **Lantern Hour in a dim room:** nothing glares, the problem and keypad are easy to read, and the timer is calm. Note anything that feels too bright or too faint.

## 3. Sound

- [ ] **Soft sounds** is off for a new child, on Add a child and Edit.
- [ ] Switched on, a right answer and time up make a soft sound in each theme (pencil, stone, chime, pop). Cairn and Sunny Squares also tick on key taps.
- [ ] A wrong answer makes no sound and no vibration, in every theme.
- [ ] Music from another app keeps playing while the game plays its sounds.

## 4. Accessibility

- [ ] Run `docs/A11Y-CHECKLIST.md` with TalkBack (and VoiceOver once there is an iPhone build). Note the rows that fail.
- [ ] With the phone's largest text size, parent screens rearrange instead of cutting words, and the play screen still fits.
- [ ] With reduce motion (Android: **Remove animations**) on, keys don't bounce and feedback doesn't hop.

## 5. Diagnostics

- [ ] **Grown-ups → Diagnostics** opens only after the parental gate.
- [ ] It says "No problems recorded" on a fresh install, or "N problems recorded since …" with today's date in your time zone.
- [ ] **View details** shows the report. It has no nickname, answer or score in it.
- [ ] **Send a report** opens the share sheet; nothing is sent until you choose an app and a recipient. Cancel is fine.
- [ ] **Clear diagnostics** empties the list.
- [ ] Force-stop the app during a game (Settings → Apps → Force stop), reopen it, and check Diagnostics: it shows that the app closed unexpectedly or stopped. No "permission" or "provenance" problem appears.

## 6. Smoother timer (Android 11 and later)

- [ ] In Sprint, the timer steps evenly. The screen doesn't blink when a game starts or ends.

## Increment 4 plan (about days 26–40, v1.0)

- `/inc4-00-kickoff`
- `/inc4-01-restore-undo-delete`: restore from a backup, undo, reset and delete.
- `/inc4-02-csv-backup-privacy`: CSV export, Android backup rules, and the in-app privacy page.
- `/inc4-03-maestro-e2e`: end-to-end tests on devices.
- `/inc4-04-device-matrix-power-playtest`: device matrix, battery drain test, playtest round 2.
- `/inc4-05-release-verification`.
- `/inc4-06-store-submission`: store listings and submission (never without your approval).

**Human tasks:**
- Create the Google Play Console account so the 14-day closed test can start.
- Finish Apple enrollment and register an iPhone for the first iOS device build.
- Ask the designer about the Sunny Squares 1.67:1 colour pair and the app icon.

## Sign-off

- [ ] I've checked the lines above. v0.3 is accepted, apart from anything I noted.
