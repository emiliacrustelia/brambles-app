---
name: inc3-00-kickoff
description: Increment 3, day 15. Launches the parallel streams for the other three themes and the theme picker, sound, accessibility, O1 error diagnostics and the two native modules (diagnostics MetricKit/ApplicationExitInfo and Android 60 Hz), with ordering constraints and human-review gates.
argument-hint: "[subagents | sessions] (default: ask)"
disable-model-invocation: true
---

# Increment 3 · Kickoff (about days 15–25)

## Goal

Start Increment 3 (v0.3): Squared Paper, Cairn and Lantern Hour plus the theme picker with Automatic; sound; accessibility; O1 error diagnostics (PLAN §6.13) including the MetricKit/ApplicationExitInfo native module; and the Android 60 Hz module (A32).

## Read first

- `docs/PROGRESS.md`, `docs/CONTRACTS.md`, README "Running parallel streams".
- PLAN §15 P5 row and the diagnostics phase split (P1, P2, P3, P5, P6 rows of the second table), §16.2 open questions 12–15 (designer items).

## Preconditions

- v0.2 signed off; `main` clean and green.
- Sound assets: the human supplies licensed or CC0 sound files for the four sets (pencil, stone, chime, pop; key, correct, time-up; soft, loudness-normalised, under 300 KB total, §6.10), or approves sources. Claude does not download audio from the web without approval.
- Native modules need a new development build after they land (approve `eas build`).

## Streams and order

| Stream | Command | Agent | Owns | Start |
| --- | --- | --- | --- | --- |
| i3-01 | `/inc3-01-themes-and-picker` | ui-dev | other themes' variant implementations, `app/child/[profileId]/themes.tsx`, resolver `BUILT_THEMES` | day 15 |
| i3-02 | `/inc3-02-sound` | ui-dev | `src/platform/sound.ts`, `assets/sounds/**`, sound switch in profile edit and parent settings | day 15 |
| i3-04 | `/inc3-04-diagnostics` | persistence-dev (pipeline) + ui-dev (screen) | `src/diagnostics/**`, error boundaries, `app/parent/diagnostics.tsx` | day 15 |
| i3-03 | `/inc3-03-accessibility` | ui-dev | labels, announcements, Dynamic Type, reduce motion across all screens and themes | after i3-01 merges |
| i3-05 | `/inc3-05-native-modules` | this session (main) with release-engineer; human review | `modules/diagnostics/**`, `modules/frame-rate/**`, config | after i3-04's event schema merges |

Ask the **integration-owner** first whether contracts change (for example diagnostics event types, a `FrameRate` adapter detail, sound adapter, error boundary props). Merge those first.

## Launch

As in `/inc1-03-streams-launch`: subagents (pass each skill's body as the task; own worktrees; `npm ci`; `git switch -c stream/<id>`; report branch and SHA) or sessions (`claude --worktree <id>` plus the command). Launch i3-01, i3-02 and i3-04 now; queue i3-03 and i3-05 and start them when their predecessors merge. Merge each stream as it finishes through the integration-owner.

## Acceptance criteria

- Three streams running, two queued with their triggers recorded in PROGRESS.md; sound-asset plan agreed; contract changes merged.

## Do not

- Start native-module work before the event schema is merged; skip human review of native code.

## Report back

Streams, branches, queued triggers, contract changes, sound-asset status. Next: wait for streams; then `/inc3-06-release-v0.3`.

Argument: $ARGUMENTS
