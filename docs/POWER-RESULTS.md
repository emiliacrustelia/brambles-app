# Power results (PLAN §12.5, §14.3, §15 P7)

Status 2026-12-13: **not measured.** The developer has no physical phones, and emulators have no
real battery, so the scripted 60-minute drain test could not run and no Instruments or Android
Profiler pass was made. This is the logged exception that the P7 exit criterion allows ("targets
met, or each miss logged with a fix or a client-approved exception"). **The developer still has to
approve it.** Nothing downloaded, no `eas build` run.

Since 2026-12-13 one Android phone (Pixel 11 Pro, Android 17) is available over USB, so the Android
drain test could now run on it with a preview build; it has not been run. iOS still has no device.

The scripts to run it later exist and have never been executed: `scripts/drain/` (see its README).
The rig, three repeats, home-screen baseline hour and one-variable-per-run list are in §12.5 and
`docs/power-analysis.md` §7.

## Targets (set before any measurement, §12.5)

| Check | Pass if | Model estimate | Result |
| --- | --- | --- | --- |
| Typical game, recent phone, 50% brightness | At most about 1.5% battery per 5-minute game (18% for the 60-minute run) | 0.6–1.2% | not measured (no devices) |
| Typical game, older LCD phone | At most 2.0% per 5-minute game (24% per hour) | 1.0–1.7% | not measured (no devices) |
| Worst case, 100% brightness, sound on, recent phone | At most 3.0% per 5-minute game | 1.2–2.2% | not measured (no devices) |
| Lantern Hour vs Sunny Squares, OLED, 50% brightness | At least 10% lower whole-device power | 28–33% | not measured (no devices; Lantern Hour is also not yet built) |
| Results, heat-map and paused screens, 2 idle minutes | No live animation or interval; CPU and GPU near the home-screen baseline | Near baseline | component tests pass (below); CPU and GPU lanes not measured (no devices) |
| Pause, background | Keep-awake released; screen can sleep on results and pause | Not modelled | covered by `PlayScreen.test.tsx` and `PlayScreen.idle.test.tsx` (keep-awake released on pause); screen sleep not observed on a device |

The adopted-settings checks that need a device are likewise not run: the built Info.plist lacks the
frame-rate override key (the permission check covers the prebuild output), an Android 11+ device
reports a 60 Hz request during play, and the comparison of shipped settings with the continuous,
120 Hz and per-key haptic variants.

## Idle check: what was done

Component tests with fake timers assert no animation, interval or app timeout while idle, which is
the "two things to confirm" in §12.4 as far as software can show it:

- Fact map: `src/features/factMaps/FactMapsScreen.test.tsx` ("holds no timer or interval when idle").
- Results: `src/features/results/ResultsScreen.idle.test.tsx` (2 minutes of fake time, zero app timers).
- Paused: `src/features/play/PlayScreen.idle.test.tsx` (2 minutes of fake time; at most the single
  engine wake-up timer for the pause-cap deadline, no display timer, no interval).

Limits: the tests count the app's own `setTimeout` calls; Reanimated's and Worklets' mocks are not
counted, so a live native animation is not ruled out by them. An Instruments or Profiler look is
not available. The check that `<ScreenBackground>` layers are rasterised once and not re-rendered
on each timer frame is also not made.

## Open

- Developer approval of this exception.
- Run `scripts/drain/` on a release or preview build on at least one recent and one older phone,
  then fill the table above.
