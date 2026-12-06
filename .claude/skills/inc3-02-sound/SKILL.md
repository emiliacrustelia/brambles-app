---
name: inc3-02-sound
description: Increment 3, stream 2. Gentle per-theme sound with expo-audio (off by default, ambient session, never on wrong answers or NPC events), the per-profile sound switch, and the permission allowlist proving expo-audio adds no microphone or background audio.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i3-02 · Sound (Increment 3)

Run as **ui-dev** (own worktree; `npm ci`; branch `stream/i3-02-sound`), or in a session `claude --worktree i3-02-sound`.

## Goal

Soft, optional sound that a parent turns on per child; it never carries information that is not on screen and never plays for a wrong answer.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §1.2 S20, A18, A38; §6.10 (sound, audio plugin options, assets); §9.1 `feedback` tokens; §10.1 Sound; §13.4 expo-audio row.

## Inputs and dependencies

- v0.2 merged; the human-supplied sound files (four sets × key, correct, time-up; CC0 or commissioned; licence notes in `assets/sounds/LICENSES.md`).

## Files to create

- `src/platform/sound.ts` implementing the C8 sound adapter with expo-audio: preload only the active theme's set (at most three clips), volume = `theme.feedback.sound.volume` × the profile's `sound_on`, ambient session that mixes with other audio and respects the iOS silent switch; `onKey`, `onCorrect`, `onTimeUp` follow the theme; never `onWrong`, never NPC events.
- `assets/sounds/<set>/{key,correct,timeup}.<ext>` (total under 300 KB) and `LICENSES.md`.
- Effects runner: play the theme's sound for `feedback` effects as allowed; swap the preloaded set when the theme changes.
- Profile edit and parent settings: the per-child sound switch (default off).

## Contracts to honour

C8 sound adapter; `app.config.ts` keeps `expo-audio` with `microphonePermission: false`, `recordAudioAndroid: false`, `enableBackgroundPlayback: false` (A38).

## Tests to write

- With `sound_on` off nothing plays; a wrong answer never plays; key/correct/time-up follow the theme flags; switching theme swaps the set; the audio session is configured as ambient (mocked).
- `npm run check:permissions` passes after a fresh prebuild (no `RECORD_AUDIO`, no media-playback service, no `audio` background mode, no microphone string).

## Acceptance criteria

- `npm run ci` green; on a phone, sound plays softly when enabled, respects the silent switch, and stays silent on wrong answers.

## Do not

- Download audio without the human's approval; add background playback or recording.

## Report back and update progress

Branch and SHA, files, asset sizes and licences, tests, permission-check output. Update PROGRESS.md i3-02 (or include the row text in your report).

Notes from the user: $ARGUMENTS
