---
name: inc3-03-accessibility
description: Increment 3, stream 3 (after the themes stream merges). Accessibility pass across every screen and all four themes - VoiceOver/TalkBack labels and announcements, Dynamic Type, reduce motion, never colour alone, contrast - with automated checks and a manual device pass.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i3-03 · Accessibility (Increment 3)

Run as **ui-dev** (own worktree; `npm ci`; branch `stream/i3-03-a11y`), or in a session `claude --worktree i3-03-a11y`.

## Goal

A child or parent using VoiceOver or TalkBack can finish a game and read results; large text works on parent screens; reduce motion removes all movement; nothing relies on colour alone.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §10.1–§10.2 in full; §3.3 (spoken problems); §6.9 Reduce motion; §9.7 (contrast checks); §1.2 A24; §15 P5 acceptance (VoiceOver and TalkBack can finish a game and read results; reduce motion removes all movement).

## Inputs and dependencies

- i3-01 merged (all four themes exist).

## Files to create or change

- `src/a11y/`: spoken problem text ("21 minus 9", "56 divided by 8", "7 times 8", "12 plus 9"), `announce()` (polite), label helpers.
- Every screen and component: roles and labels (keys "7", "Delete", "Check answer"; Skip; Pause; timer read on focus only, plus a polite once-a-minute announcement in Sprint and Versus); new problems announced politely with focus kept on the keypad; feedback announced ("Right, plus 3", "Answer: 56. Minus 1"); charts' summaries and table toggles; heat-map cells labelled with status in words.
- Dynamic Type and font scale up to 200% on parent screens and lists; play numerals capped at 1.3×.
- Reduce motion: `useReducedMotion()` combined with `AccessibilityInfo.isReduceMotionEnabled()` swaps every movement for `theme.motion.reducedMotion` in all themes.
- Countdown setup hint (10 s or more) when a screen reader is on (A24), if not already present.
- `docs/A11Y-CHECKLIST.md`: the manual VoiceOver and TalkBack pass (focus order, labels, Dynamic Type, reduce motion) with results per theme.

## Contracts to honour

C7 props (labels are props where the contract says so); file change requests for missing label props.

## Tests to write

- Component tests asserting roles and labels on keypad, Skip, Pause, timers, results rows, chart summaries and heat-map cells, in all four themes.
- Reduce-motion tests: no movement animations when enabled.
- Contrast test green (or designer sign-off recorded).

## Acceptance criteria

- `npm run ci` green; the manual pass in `docs/A11Y-CHECKLIST.md` shows a full game and results completed with VoiceOver and with TalkBack; reduce motion removes all movement.

## Do not

- Announce the timer continuously; add sounds that carry information not on screen.

## Report back and update progress

Branch and SHA, changes, tests, manual-pass results, open issues. Update PROGRESS.md i3-03 (or include the row text in your report).

Notes from the user: $ARGUMENTS
