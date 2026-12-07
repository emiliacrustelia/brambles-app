# Power and battery estimate: kids' math-facts game (planned, not built)

Date: 2026-12-05. **Everything below is a model-based estimate from the planned design, not a measurement of the app.** The model is `/home/claude/plan/power_model.py` (output reproduced in section 8). Component ranges are engineering estimates anchored to the published sources in section 9; the specific watt figures per component are mine, and are the weakest part of the analysis. Verify with the section 7 protocol once a build exists.

## 1. What the plan implies for power (from game-plan.md / themes.ts)

| Plan fact | Where | Power relevance |
|---|---|---|
| Timer is `withTiming(0, {duration: remainingMs, easing: linear})` (continuous) for bar (Squared Paper, Sunny Squares) and ring (Lantern Hour); only Cairn pebbles step per second (`timerUpdate: 'perSecond'`) | §6.9, themes table | 3 of 4 themes redraw every display frame for the whole Answering time |
| Pebble timer steps from a **250 ms display interval**; time readout updates **4x/s** | §6.9, §2.2 | JS wakeups 4/s when the visible value changes at most 1/s |
| `expo-keep-awake` on in the play layout only, released on results and pause | §2.5, §6.11 | Correct. Pausing also triggers on `inactive`/background. |
| One wake-up timer; engine uses timestamps, no tick interval | §6.5, §6.11 | Good, no polling loop |
| SQLite insert per scored attempt, serialized async queue; one transaction at completion | §6.7 | Negligible energy (see 3.5) |
| Haptics **on by default**; events are key, correct, time-up | §6.10, A18 | Small but the largest "small" item (about 2-3%) |
| Sound off by default, ambient audio session, 3 short clips | §6.10 | Zero when off |
| No network calls | summary | App-attributable radio power is 0 |
| Heat map is 169 memoised View cells, static; "Nothing loops" | §6.8-6.9 | Good for idle screens |
| Lantern Hour background `#262B38`, surface `#313849`, text `#E9E5DA`, accent `#D8B57A` | themes.ts | Not black: see section 4 |
| No mention of refresh rate / frame-rate hints anywhere (grep for refresh, fps, frame rate, 120, ProMotion returned nothing relevant) | whole plan | Gap: see recommendation 2 |

## 2. Per-component power model (watts at the battery, screen on, game running)

Typical = 50% brightness slider, light theme, continuous timer at the device's top refresh rate, haptics on, sound off.

| Component | iPhone 17 class (OLED, 120 Hz LTPO) | Mid-range Android (AMOLED, 90/120 Hz) | Budget/older LCD phone (60 Hz) | Basis |
|---|---|---|---|---|
| Display, 50% slider, light theme | 0.55-0.81 | 0.66-0.97 | 0.90-1.40 | OLED: panel 0.10-0.22 W fixed + white-screen nits x W/nit x screen emission factor 0.81. LCD: backlight, content-independent |
| Display, 100% slider, light theme | 1.9-2.6 | 1.8-2.6 | 1.7-2.6 | same model at ~1000 / 700 nits (assumed manual-max white) |
| SoC + RAM + idle radios, UI static, JS idle | 0.30-0.60 | 0.50-0.90 | 0.70-1.20 | estimate; includes system Wi-Fi/cell idle that the app does not cause |
| Continuous timer animation (GPU + compositor + panel at high refresh), incremental | 0.12-0.32 @120 Hz; 0.08-0.22 @60 Hz | 0.25-0.60 @120; 0.15-0.40 @60 | 0.20-0.50 @60 | estimate. Anchor: 120 Hz cost about 8% of screen-on life on a Galaxy S20 Ultra (10 h 24 m at 60 Hz vs 9 h 35 m at 120 Hz) |
| Stepwise timer (1 step/s) | 0.01-0.04 | 0.01-0.04 | 0.005-0.03 | estimate; assumes display can drop to low refresh when static (LTPO / VRR) |
| JS timers (4 Hz readout) | 0.01-0.05 | same | same | estimate; 0.003-0.015 if woken only on second boundaries |
| SQLite insert per answer (about 1 per 3 s) | 0.0002-0.003 | same | same | 0.5-5 mJ per write incl. flash |
| Haptics (about 1 event/s while playing) | 0.012-0.06 | 0.012-0.06 (ERM motors on budget phones: upper end) | same | 12-60 mJ per event |
| Audio, if enabled by parent | 0.01-0.08 | same | same | short clips, about 10% duty |
| Radios caused by app | 0 | 0 | 0 | no network calls |

### Approximate share of power (typical, mid values)

| Component | iPhone class | Mid Android | Budget LCD |
|---|---|---|---|
| Display | 48% | 41% | 46% |
| SoC baseline | 32% | 35% | 38% |
| Timer animation | 16% | 21% | 14% |
| JS timers | 2% | 1.5% | 1% |
| Haptics | 2.5% | 2% | 1.4% |
| SQLite | 0.1% | 0.1% | 0.1% |
| Audio (off) / app radios | 0 | 0 | 0 |

At 100% brightness with sound on, display rises to 60-74% and animation falls to 7-12%.

## 3. Battery impact

Capacity: iPhone 17 is 3,692 mAh (MacRumors teardown report; iPhone 16 is 3,561 mAh), converted at an assumed 3.89 V nominal, giving about 14.4 Wh. Mid-range Android assumed 5,000 mAh at 3.87 V, about 19.4 Wh, at 95% health. Budget phone is the same cell at 80% health (15.5 Wh usable). A budget tablet (iPad-9-class, 32.4 Wh from memory, **not verified**) is shown as a sensitivity.

Scenarios: **Typical** = 50% slider, light theme, continuous timer, haptics on. **Worst** = 100% slider, light theme, continuous timer, haptics and sound on. Ranges are low-high corners of the component ranges; the bracket is the midpoint.

| Device class | Typical, 5-min game | Typical, per hour | Worst, 5-min game | Worst, per hour |
|---|---|---|---|---|
| iPhone 17 class (14.4 Wh) | 0.6-1.1% [0.8] | 7-13% [10] | 1.4-2.2% [1.8] | 16-26% [21] |
| Mid-range Android (19.4 Wh) | 0.65-1.2% [0.9] | 8-14% [11] | 1.2-2.0% [1.6] | 14-23% [19] |
| Older/budget LCD phone (80% health) | 1.0-1.7% [1.4] | 12-21% [16] | 1.4-2.4% [1.9] | 17-29% [23] |
| Budget tablet, 32.4 Wh x 80% (sensitivity) | 0.65-1.1% [0.9] | 8-14% [11] | 1.2-1.8% [1.5] | 14-22% [18] |

Implied screen-on play time on a full battery at typical settings: about 10 h (iPhone), 9 h (mid Android), 6 h (budget).

Caveats that matter most: (a) the white-screen nits at the 50% and 100% slider positions; (b) the incremental animation cost, which I could not pin to a published per-app number; (c) battery health; (d) a full-battery figure ignores that real 5-minute games are split between the animated Answering state and feedback/pause states (the model assumes animation runs the whole game, which overstates it by roughly 10-20% of the animation share).

## 3.5 Small items

Per 5-minute Sprint (about 300 s): haptics 3.6-18 J, SQLite 0.06-0.9 J, 4 Hz JS timers 3-15 J, audio (if on) 3-24 J, against about 400-1000 J total. SQLite is irrelevant to battery; batching it is a durability/latency decision, not a power one. Haptics are real but small.

## 4. Light vs dark theme (Lantern Hour)

Published research: Purdue (2021) tested Pixel 2, Moto Z3, Pixel 4 and Pixel 5 with six Google apps. Dark mode saved **about 3-9% of power at 30-50% brightness and about 39-47% at 100% brightness**, and Google News in light mode at 20% brightness drew about the same as dark mode at 50% on a Pixel 5. Apple's own Power Profiler guidance also says apps with high display power should reduce average pixel luminance, for example by supporting dark appearance, and MetricKit exposes `PixelLuminanceMetric` (average pixel luminance on OLED).

Model for this app (gamma 2.2, blue-weighted subpixel power, screen area mix 45% background, 30% surface, 15% keys, 7% text, 3% accent):

| Theme | Relative OLED emission (white = 1) |
|---|---|
| Squared Paper | 0.81 |
| Sunny Squares | 0.81 |
| Cairn | 0.70 |
| **Lantern Hour** | **0.10** (the `#262B38` background alone is only 0.025; the lighter surfaces `#313849`/`#3B4357` and the `#E9E5DA` text and `#D8B57A` accent supply the rest) |

So `#262B38` is close to black in OLED terms: Lantern emits about 12% of the light-theme pixel power. The cost of "not pure black" is small (the background contributes about 0.01 of the 0.10); the text and key surfaces dominate.

System-level result (OLED only; LCD saves about 0-3% because the backlight is constant):

| | iPhone class | Mid Android |
|---|---|---|
| 50% slider: model | 1.42 W to 0.95 W (-33%) | 2.01 W to 1.44 W (-28%) |
| 100% slider: model | 3.00 W to 1.15 W (-62%) | 3.41 W to 1.62 W (-53%) |
| Purdue measured (mixed apps) | -3 to -9% | -39 to -47% at 100% |

The model is higher than Purdue because this app has large flat fields (the best case for dark themes) and because my 50%-slider nit assumption may be high; Purdue's apps include photos and maps that stay mid-tone in dark mode. **Planning number: Lantern Hour saves roughly 10-30% of whole-device power at typical brightness and 40-60% at full brightness on OLED phones, and about 0 on LCD phones and tablets.** In 5-minute-game terms on an iPhone: about 0.55% vs 0.82% (model). Note the heat map's "unreliable" cells use a white `#FFFFFF` fill on Lantern (themes.ts), which is the one bright area on a dark screen.

The planned "Automatic" theme (Squared Paper when OS is light, Lantern Hour when dark) is a good default for power.

## 5. Ranked design recommendations

Ranked by estimated impact on a typical OLED phone session (mid values).

1. **Make the timer step, not stream (about 10-20% of total power).** Three of four themes use a continuous linear `withTiming` for the entire Answering state (§6.9). That keeps the GPU/compositor and the panel at a high refresh rate. Recommendation: update the visible bar/ring at 4-10 steps per second (a bar over a 300 s Sprint needs under 1 px of change per second), or at least gate it so a 5-minute bar moves a few times per second; make the pebble style the default pattern. If a smooth look is wanted only for per-problem timers (2-20 s), keep continuous there and step the 3-10 minute clocks. Animate `transform` (scaleX / rotation / SVG `strokeDashoffset` through animated props), never `width`/layout, so each frame is a UI-thread property update instead of a Fabric layout commit.
2. **Control refresh rate explicitly (about 5-15%).** The plan never mentions it. On iPhone ProMotion, third-party continuous animation only runs above 60 Hz if `CADisableMinimumFrameDuration` is set in Info.plist; do not set it (this is my recollection of Apple behavior; verify in Xcode). On Android 11+, request a frame rate (`Window.setFrameRate()` / `preferredDisplayModeId`, via a small native module or `expo-build-properties` config) for 60 Hz during play and let results/heat-map screens fall to the system's idle rate. Practically: timer and keypad do not need 120 Hz.
3. **Default to the dark theme where the OLED share is high, and cap brightness expectations (about 10-30% on OLED).** Keep Automatic as the default; consider showing Lantern Hour first in the picker. Do not re-brighten dark surfaces; the heat-map unreliable-cell white fill should become a dim fill on Lantern. For LCD devices the theme choice does not matter, brightness does: add a one-line parent tip ("lower brightness saves more battery than any app setting"). The app should not override system brightness.
4. **Reduce JS wakeups to what changes (about 1-2%).** Replace the 250 ms pebble interval and 4 Hz m:ss readout with timers scheduled for the next visible change (next second boundary). The plan's single wake-up timer for engine deadlines is already right.
5. **Keep-awake, pause and idle behavior (already mostly right).** Keep `expo-keep-awake` strictly during countdown and play (plan §6.11 does this). Verify it is released on pause, results, and the pause-cap overlay so a handed-off device can sleep, and that the pause timer (10-minute cap) does not keep a run loop alive. Results, heat map and paused screens must have no running animations or intervals (plan says "nothing loops": enforce with a test that no Reanimated animation or interval is live on those routes).
6. **Haptics (about 2-3%).** Keep on by default but drop the per-key haptic (keep correct and time-up) to cut about 70% of events; use the lightest impact style.
7. **SQLite writes (below 0.1%).** Per-answer inserts are fine for battery; keep WAL and the serialized queue. Batching is optional.
8. **Sound (off by default).** Fine. When on, release the audio player/session on pause and results.

Conflicts between the plan and these recommendations: §6.9 continuous `withTiming` for bar and ring; the 250 ms pebble interval and 4 Hz readout; absence of any frame-rate policy; `<ScreenBackground>` `wobblyGrid` and `doodles` (confirm these are static layers, rasterized once, not re-rendered per timer frame); haptics on key presses by default. Nothing in the plan conflicts with keep-awake, offline operation, or pause-on-background.

## 6. Tool names, verified current (as of 2026-12-05)

- **Xcode Instruments > Power Profiler** (Xcode 26; requires iPhone with iOS 26+ or iPad with iPadOS 26+). Shows system power as a fraction of battery per hour, display brightness, thermal state, and per-app lanes for CPU, GPU, display and networking. Overall power reads 0 while charging, so use wireless debugging. Also available untethered through Settings > Developer > Performance Trace (Power Profiler mode), exported as `.atrc`.
- **MetricKit** (daily reports, includes CPUTimeMetric, GPUTimeMetric, `PixelLuminanceMetric`, `HitchTimeMetric`; new async `MetricManager` in iOS 27+). Xcode Organizer provides fleet energy data after release.
- **Android Studio Power Profiler** (since Hedgehog; the release page I fetched lists a newer stable, "Rabbit 2", which I could not corroborate, so check the version name in your install). Rails (ODPM): requires Android 10+ and **Pixel 6 and later Pixels**; categories CPU big/mid/little, GPU, display, cellular, WLAN, memory, UFS, sensors. Other devices only get Capacity/Charge/Current from the fuel gauge. It measures the whole device, not one app.
- **Battery Historian is no longer actively maintained** (its own page says so); Google points to system tracing, the Macrobenchmark power metric, and Power Profiler. `adb shell dumpsys batterystats --reset` then `adb bugreport` still works and is useful for per-UID estimates.

## 7. How to measure for real

1. **Build for release** (not a dev build; the Metro/dev client inflates JS cost). iOS: `npx expo run:ios --configuration Release`; Android: `--variant release`. Use real devices, not simulators.
2. **Rig:** airplane mode with Wi-Fi off (the app is offline, this removes noise), Bluetooth off, auto-brightness off, fixed brightness (record nits with a lux/nits meter or app if available), Low Power Mode / Battery Saver off, other apps closed, same room temperature, battery 40-80% (no charging, no wired debugging if using the fuel gauge).
3. **Scripted play:** automate a 5-minute Sprint with the same answer cadence (for example Maestro, Detox, or `adb shell input` for keypad taps; on iOS use XCUITest). Keep haptics and sound on/off per run as a variable.
4. **Quick instrument pass:** Instruments Power Profiler, 3 runs per theme/timer config; compare relative "power impact" lanes (values are not comparable across device models). On Pixel 6+: Android Studio System Trace with power rails, read Display, GPU, CPU lanes, 3 runs.
5. **A/B matrix:** Squared Paper vs Lantern Hour; continuous vs stepwise timer; 60 vs 120 Hz; haptics on/off; 50% vs 100% brightness; results/heat-map screen idle for 2 minutes (target: near-baseline, no CPU/GPU activity).
6. **Manual drain protocol (no tools):** charge to 100%, unplug, screen on in the app for 60 minutes of scripted play, record battery % (and on Android `adb shell dumpsys battery` for level/charge counter, `dumpsys batterystats` for estimates). Repeat 3 times; also run a baseline hour with the screen on the home screen at the same brightness to separate display from app cost. Subtract baseline to get the app's increment. Expect 1-2% resolution noise, so use 60-minute runs, not 5-minute runs, and compare against the table in section 3 (iPhone 7-13% per hour typical).
7. **Field data:** MetricKit daily payloads and Xcode Organizer for iOS; Android vitals plus `dumpsys batterystats --checkin` from QA devices.

## 8. Model output

```
## A. Screen emission factor L (white = 1.00), power-weighted vs luma-weighted
Squared Paper  L_power=0.814  L_luma=0.818
Cairn          L_power=0.700  L_luma=0.713
Sunny Squares  L_power=0.805  L_luma=0.814
Lantern Hour   L_power=0.101  L_luma=0.098
Lantern emits 12.4% of Squared Paper pixel power (so display emission saving 88%)
pure #000 background for reference L= 0; #262B38 alone = 0.0249

## B. Component table (W, lo-hi), 50% slider, light theme (Squared Paper), continuous timer, haptics on, sound off

iPhone 17 class (OLED LTPO 120 Hz)  [14.4 Wh usable]
  display          0.55-0.81  (47.9% of mid)
  soc_baseline     0.30-0.60  (31.8% of mid)
  timer_animation  0.12-0.32  (15.5% of mid)
  js_timers        0.01-0.05  ( 2.1% of mid)
  sqlite           0.00-0.00  ( 0.1% of mid)
  haptics          0.01-0.06  ( 2.5% of mid)
  audio            0.00-0.00  ( 0.0% of mid)
  radios_app       0.00-0.00  ( 0.0% of mid)
  TOTAL            0.99-1.84 W  (mid 1.42)

Mid-range Android (AMOLED 120 Hz, 5000 mAh)  [18.4 Wh usable]
  display          0.66-0.97  (40.6% of mid)
  soc_baseline     0.50-0.90  (34.9% of mid)
  timer_animation  0.25-0.60  (21.2% of mid)
  js_timers        0.01-0.05  ( 1.5% of mid)
  sqlite           0.00-0.00  ( 0.1% of mid)
  haptics          0.01-0.06  ( 1.8% of mid)
  audio            0.00-0.00  ( 0.0% of mid)
  radios_app       0.00-0.00  ( 0.0% of mid)
  TOTAL            1.43-2.59 W  (mid 2.01)

Older/budget LCD phone (60 Hz, 5000 mAh, 80% health)  [15.5 Wh usable]
  display          0.90-1.40  (45.7% of mid)
  soc_baseline     0.70-1.20  (37.7% of mid)
  timer_animation  0.20-0.50  (13.9% of mid)
  js_timers        0.01-0.05  ( 1.2% of mid)
  sqlite           0.00-0.00  ( 0.1% of mid)
  haptics          0.01-0.06  ( 1.4% of mid)
  audio            0.00-0.00  ( 0.0% of mid)
  radios_app       0.00-0.00  ( 0.0% of mid)
  TOTAL            1.82-3.21 W  (mid 2.52)

Budget tablet (LCD 60 Hz, ~32.4 Wh iPad-9-class, 80% health)  [25.9 Wh usable]
  display          1.35-2.10  (62.3% of mid)
  soc_baseline     0.50-0.90  (25.3% of mid)
  timer_animation  0.15-0.40  ( 9.9% of mid)
  js_timers        0.01-0.05  ( 1.1% of mid)
  sqlite           0.00-0.00  ( 0.1% of mid)
  haptics          0.01-0.06  ( 1.3% of mid)
  audio            0.00-0.00  ( 0.0% of mid)
  radios_app       0.00-0.00  ( 0.0% of mid)
  TOTAL            2.02-3.51 W  (mid 2.77)

## C. Headline: % battery per 5-min game and per hour (range lo-hi, mid in brackets)

Typical (50% slider, light theme, continuous timer, haptics on, sound off)
  iPhone 17 class (OLED LTPO 120 Hz)                   0.99-1.84 W | 5min 0.57-1.07% [0.82] | 1h 6.9-12.8% [9.9] | hrs on screen 10.1
  Mid-range Android (AMOLED 120 Hz, 5000 mAh)          1.43-2.59 W | 5min 0.65-1.17% [0.91] | 1h 7.8-14.1% [10.9] | hrs on screen 9.2
  Older/budget LCD phone (60 Hz, 5000 mAh, 80% health) 1.82-3.21 W | 5min 0.98-1.73% [1.36] | 1h 11.8-20.8% [16.3] | hrs on screen 6.1
  Budget tablet (LCD 60 Hz, ~32.4 Wh iPad-9-class, 80% 2.02-3.51 W | 5min 0.65-1.13% [0.89] | 1h 7.8-13.6% [10.7] | hrs on screen 9.4

Worst (100% slider, light, continuous, haptics+sound on)
  iPhone 17 class (OLED LTPO 120 Hz)                   2.34-3.76 W | 5min 1.36-2.18% [1.77] | 1h 16.3-26.2% [21.2] | hrs on screen 4.7
  Mid-range Android (AMOLED 120 Hz, 5000 mAh)          2.61-4.31 W | 5min 1.18-1.95% [1.57] | 1h 14.2-23.4% [18.8] | hrs on screen 5.3
  Older/budget LCD phone (60 Hz, 5000 mAh, 80% health) 2.63-4.49 W | 5min 1.42-2.42% [1.92] | 1h 17.0-29.0% [23.0] | hrs on screen 4.3
  Budget tablet (LCD 60 Hz, ~32.4 Wh iPad-9-class, 80% 3.63-5.59 W | 5min 1.17-1.80% [1.48] | 1h 14.0-21.6% [17.8] | hrs on screen 5.6

## D. Light vs dark (Lantern Hour), OLED classes; mid W and savings
  iPhone 17 class (OLED LTPO 120 Hz)        50%: light 1.42 W, Cairn 1.34 W, Lantern 0.95 W -> saves 0.46 W = 33% of total
  iPhone 17 class (OLED LTPO 120 Hz)       100%: light 3.00 W, Cairn 2.71 W, Lantern 1.15 W -> saves 1.86 W = 62% of total
  Mid-range Android (AMOLED 120 Hz, 5000 m  50%: light 2.01 W, Cairn 1.92 W, Lantern 1.44 W -> saves 0.57 W = 28% of total
  Mid-range Android (AMOLED 120 Hz, 5000 m 100%: light 3.41 W, Cairn 3.13 W, Lantern 1.62 W -> saves 1.80 W = 53% of total
  luma-weighted L: light 0.818 dark 0.098 (dark/light = 0.12)
  luma-weighted L: light 0.818 dark 0.098 (dark/light = 0.12)
  LCD classes: backlight constant, saving ~0-3% (not modeled).

## E. Timer animation design (typical 50%, mid W, 5-min game %battery)
  iPhone 17 class (OLED LTPO 120 Hz)       continuous@120Hz 1.42 W (0.82%), continuous@60Hz 1.35 W (0.78%), stepwise+VRR drop 1.19 W (0.69%) -> saving 16% vs continuous@max
  Mid-range Android (AMOLED 120 Hz, 5000 m continuous@120Hz 2.01 W (0.91%), continuous@60Hz 1.86 W (0.84%), stepwise+VRR drop 1.58 W (0.72%) -> saving 21% vs continuous@max
  Older/budget LCD phone (60 Hz, 5000 mAh, continuous@60Hz 2.52 W (1.36%), continuous@60Hz 2.52 W (1.36%), stepwise+VRR drop 2.16 W (1.16%) -> saving 14% vs continuous@max
  Budget tablet (LCD 60 Hz, ~32.4 Wh iPad- continuous@60Hz 2.77 W (0.89%), continuous@60Hz 2.77 W (0.89%), stepwise+VRR drop 2.49 W (0.80%) -> saving 10% vs continuous@max

## F. Per-component shares, mid values, typical (avg of OLED phones) and worst
  typical iPhone 17 class (OLED LTPO 120 Hz) display 48%, soc_baseline 32%, timer_animation 16%, js_timers 2%, sqlite 0%, haptics 3%
  typical Mid-range Android (AMOLED 120 Hz,  display 41%, soc_baseline 35%, timer_animation 21%, js_timers 1%, sqlite 0%, haptics 2%
  typical Older/budget LCD phone (60 Hz, 500 display 46%, soc_baseline 38%, timer_animation 14%, js_timers 1%, sqlite 0%, haptics 1%
  worst   iPhone 17 class (OLED LTPO 120 Hz) display 74%, soc_baseline 15%, timer_animation 7%, js_timers 1%, sqlite 0%, haptics 1%, audio 1%
  worst   Mid-range Android (AMOLED 120 Hz,  display 64%, soc_baseline 20%, timer_animation 12%, js_timers 1%, haptics 1%, audio 1%
  worst   Older/budget LCD phone (60 Hz, 500 display 60%, soc_baseline 27%, timer_animation 10%, js_timers 1%, haptics 1%, audio 1%

## G. Small items: energy per 5-min Sprint (J, mid)
  haptics        3.60-18.00 J of ~400-1000 J total
  sqlite         0.06-0.90 J of ~400-1000 J total
  audio          3.00-24.00 J of ~400-1000 J total
  js_timers 4Hz  3.00-15.00 J of ~400-1000 J total

## H. Sensitivity: iPhone typical 5-min % with one change
  brightness 100%        3.00 W (1.74% / 5 min), delta +112%
  Lantern Hour           0.95 W (0.55% / 5 min), delta -33%
  haptics off            1.38 W (0.80% / 5 min), delta -3%
  stepwise timer+VRR     1.19 W (0.69% / 5 min), delta -16%
  timer capped at 60 Hz  1.35 W (0.78% / 5 min), delta -5%

## I. Monte-Carlo-free corner check: iPhone typical lo/hi corners 5 min %
  0.57-1.07%
```

Full source: `/home/claude/plan/power_model.py`. Key parameters are in the `DEVS` list and the constants beneath it; edit and re-run to test other devices or assumptions.

## 9. Sources

- Purdue, dark mode battery study (2021): https://www.purdue.edu/newsroom/releases/2021/Q3/dark-mode-may-not-save-your-phones-battery-life-as-much-as-you-think,-but-there-are-a-few-silver-linings.html
- Apple, Measuring your app's power use with Power Profiler: https://developer.apple.com/documentation/xcode/measuring-your-app-s-power-use-with-power-profiler.md
- Apple, MetricKit (PixelLuminanceMetric etc.): https://developer.apple.com/documentation/metrickit.md
- Android Developers, Power Profiler (ODPM, Pixel 6+): https://developer.android.com/studio/profile/power-profiler
- Android Developers, Battery Historian (not maintained; batterystats commands): https://developer.android.com/studio/profile/battery-historian
- MacRumors, iPhone 17/16 battery capacities (mAh): https://www.macrumors.com/2025/09/19/iphone-17-and-17-pro-sim-esim-battery-capacities/
- Ubergizmo, 60 Hz vs 120 Hz battery test (S20 Ultra, PhoneBuff): https://ubergizmo.com/2020/06/60hz-vs-120hz-battery-test
- Android Studio releases: https://developer.android.com/studio/releases

Not found / not verified: iPhone Wh figures (converted from mAh at an assumed 3.89 V); per-component watt values for RN/Reanimated animation (no published per-app number found); iPad 9th gen 32.4 Wh; the iPhone 120 Hz `CADisableMinimumFrameDuration` behavior.
