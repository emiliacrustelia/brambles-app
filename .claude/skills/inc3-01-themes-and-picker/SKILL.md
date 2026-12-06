---
name: inc3-01-themes-and-picker
description: Increment 3, stream 1. Every remaining variant implementation for Squared Paper, Cairn and Lantern Hour (pebble and ring timers, stone slot and pill, square/pebble/circle keys, pebble path, heat-cell shapes, pencil/settle/fade feedback, grid background, owl badge), the theme picker with Automatic and the Light look row, and removal of all placeholders.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i3-01 · Other themes and the theme picker (Increment 3)

Run as **ui-dev** (own worktree; `npm ci`; branch `stream/i3-01-themes`), or in a session `claude --worktree i3-01-themes`.

## Goal

All four themes render every screen correctly; the child picks a theme (or Automatic) and it applies at once without affecting scores. Sunny Squares remains the default light theme.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §1.2 S6, A16, A35; §9.1–§9.7 in full; §8.2 Theme picker; §6.9 (ring timer animates rotation or `strokeDashoffset`; tapping the ring pauses); §12.3 and §12.4 item 3 (Automatic and dark surfaces); §14.3 component bullets for the theme picker and "each variant renders for each theme"; §16.2 questions 12–15.
- `design/themes.ts`, `design/ui_directions.html` (the three other directions).

## Inputs and dependencies

- v0.2 merged; Sunny Squares variants and placeholders from 03c.

## Files to create

- Variant implementations (one props interface each, §9.3): `PebbleTimer` (one stone per second for Countdown; for long clocks 10 stones of total/10 as the plan proposes, designer to confirm), `RingTimer` (stepped in Sprint/Versus; tap to pause; labelled "Pause"), `StoneSlot`, `Pill`, keys `square`, `pebble` (corners from `keyCornersAt`), `circle` (`keyHeight` as diameter), `PebblePath`, `Counter`, heat cells `square`, `pebble`, `circle`, feedback `Pencil`, `Settle`, `Fade`, background `Grid`, opponent `OwlBadge`. Delete every placeholder; the registry must compile only with real implementations.
- Resolver: `BUILT_THEMES` becomes all four; Automatic gives Lantern Hour in dark and the profile's `light_theme` in light (§9.4); the resolved theme stays fixed from the 3-2-1 countdown until results (A35).
- `app/child/[profileId]/themes.tsx`: four preview tiles drawn with each theme's tokens (background, a key, the timer style, name and description from `themes.ts`) plus **Automatic** (selected for new profiles; shows which theme is active now); the **Light look** row (Sunny Squares, Squared Paper, Cairn) while Automatic is selected; "Themes change the look, not the scores". Picking writes `theme_pref` (and `light_theme` only from the Light look row), updates context at once and swaps the preloaded sound set. Add the Themes button to the child home and the theme row to profile edit.
- Parent screens use the resolved theme with `plain` background and no decorations; the profile picker and Welcome stay on `defaultThemeId` (Sunny Squares).
- Android 7–8 shadow fallback (offset View) where `boxShadow` fails (§9.4).

## Contracts to honour

C7 props and resolver signature; never edit `themes.ts`.

## Tests to write

- Every variant renders for every theme in `themeOrder`; no placeholder remains (test).
- Automatic: dark → Lantern Hour; light or unknown → `light_theme`; a fixed theme ignores the device; an appearance change mid-game applies only after results; the Light look row writes `light_theme` and a fixed pick does not.
- Ring timer: stepped 4–10 times a second in Sprint/Versus, rotation or `strokeDashoffset`, never width; tap sends PAUSE.
- Contrast test green for all four themes, or the two flagged tokens signed off by the designer (§9.7).

## Acceptance criteria

- `npm run ci` green; the play screen, results and fact maps render in all four themes on a phone (screenshots kept for the designer's review, §16.1 "designer signs off on screenshots").
- Dim-room review of Lantern Hour done by the human (§9.6, open question 13).

## Do not

- Move keypad, Skip or ✓ between themes; let theme choice touch scores or records.

## Report back and update progress

Branch and SHA, variants, tests, contrast results, screenshots location, designer questions. Update PROGRESS.md i3-01 (or include the row text in your report).

Notes from the user: $ARGUMENTS
