# Drain test scripts (PLAN §12.5): written, not run

No physical phones were available, and emulators have no real battery, so these have never been
executed. `docs/POWER-RESULTS.md` records the logged exception. The rig, the 3 repeats, the
home-screen baseline hour and the one-variable-per-run list are in PLAN §12.5; read it before use.

| File | Use |
| --- | --- |
| `android-drain.sh` | An hour of 5-minute Sprints through `adb shell input` and `uiautomator dump`, skipping at a steady pace; saves `dumpsys battery` before and after and `dumpsys batterystats`. |
| `drain-sprint.yaml` | The Maestro variant: one Sprint answered correctly about every 2 s plus Maestro's own step time; run it 12 times. |

Both need a release or preview build (not the 10x-clock `e2e` build, not a development build).
