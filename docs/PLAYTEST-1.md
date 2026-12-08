# Playtest round 1 (step 06, PLAN §14.4)

The parent runs the session; the developer reads the notes afterwards. Sunny Squares only, all three modes.

## Ethics (read before starting)

- Written parental consent for each child, kept by the parent, not in this repository.
- No photos, video or voice recordings of children. No names, nicknames, ages in years or schools in this file: call each child "Child A", "Child B", … and give an age band (6–7, 8–10).
- Any child may stop at any time, for any reason, without being asked why.
- Notes describe what the child did and said about the game, not the child.
- The plan asks for builds through TestFlight or Play internal testing (§14.4). Until those exist, the development or preview build on the family's own phone is used; record which (developer decision, 2026-12-08). A development build needs the laptop's Metro: keep the phone on USB with `adb reverse tcp:8081 tcp:8081`.

## Session plan (about 15 minutes per child)

1. The parent sets up a Sprint card (3 min, + and −) and hands over the phone. Do not explain the keypad.
2. Watch the first minute without helping. Note whether the child finds ✓ and Skip.
3. After the Sprint, look at the results together.
4. A Countdown game (5 s per problem).
5. A Versus game on Easy.
6. Ask the four questions below in the child's own words. Write down short quotes only when they say something about the game.

## Questions (§14.4)

1. Do they find ✓ and Skip? (without help / after a hint / not at all)
2. Is −1 upsetting? (watch the face and words when a wrong answer shows "Answer: n · −1")
3. Does the timer cause stress? (rushing, freezing, comments about time)
4. Can they read every problem? (size, symbols ÷ and −, two-digit numbers)

## Setup

| Date | Build (profile, commit) | Device | Children (count, age bands) | Run by |
| --- | --- | --- | --- | --- |
| 2026-12-08 | development b681df5f, JS at main 6328fcf (Metro over USB) | Pixel 11 Pro, Android 17 | 1 (6–7) | Emilia Wang (parent) |

## Findings

Severity: **S1** blocks play or upsets the child; **S2** confuses or slows the child; **S3** minor or cosmetic.

| # | Child | Mode | Observation | Question | Severity | Proposed action | Owner / step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | A | Sprint, Countdown | Found ✓ and Skip only after a hint | Q1 | S2 | Make ✓ and Skip easier to see without moving them (they keep their place in every theme, §10.2): larger Skip target and label, a stronger outline or fill on ✓. Colours and sizes come from `themes.ts`, so a colour change is a request to the designer. Recheck in playtest round 2 | Designer + ui-dev · Inc 3 (i3-01) |
| 2 | A | Sprint, Countdown | −1 was not upsetting. The parent wants the correct answer shown more prominently after a wrong answer or time-out | Q2 | S3 | Show "Answer: n" larger (today it uses the `scoreHud` size) or put the correct answer into the answer slot during the hold. Keep it neutral: no red, no shake (§10.2) | ui-dev · Inc 2 |
| 3 | A | Sprint, Countdown | The timer did not cause stress | Q3 | — | None | — |
| 4 | A | Countdown | After a wrong answer the next few problems were slower. Session data (`attempt.response_ms`, games 13–15) agrees, though the numbers are small: the problem right after a miss averaged 4.6 s in Countdown (n = 3, all misses were time-outs) and 5.5 s in Versus (n = 8), against 3.3 s and 4.0 s otherwise. The second problem after a miss was back to normal (3.0 s, 3.6 s). Sprint showed no slowdown (4.0 s vs 4.0 s) | Q3 | S3 | Recheck with more games in playtest round 2. If it holds, consider a calmer time-out feedback or a short "ready" beat before the next Countdown problem; the wrong-answer hold itself does not use problem time | Developer · Inc 2 (with i2-03 charts data) |
| 5 | A | Sprint, Countdown | Read every problem | Q4 | — | None | — |
| 6 | A | Countdown | Sometimes confused + with × and − with ÷; possibly fatigue late in the game | Q4 | S2 | Make operators easier to tell apart in the problem line: heavier stroke and more space around the operator, and check the + / × and − / ÷ glyphs in the theme font at play size. The problem is already spoken in words for screen readers. Parents can also pick fewer operations | Designer + ui-dev · Inc 3 (i3-01, i3-03) |
| 7 | A | Versus | The computer's score caused some anxiety at first; confidence grew as the child solved more (the game ended in a win, 184 to 115) | Q3 | S2 | Option to play Versus with the computer's score hidden: a small up arrow that fades when the computer scores, a down arrow when it loses a point, and the result only at the end. Needs a plan decision: where the option lives (card or profile setting) and whether that changes the schema or `GameConfig` contracts | Client decision → integration-owner · Inc 2 (i2-04 custom NPC) |

## Summary for the parent's review

- Headlines: no blockers (no S1). The child played all three modes, read every problem, and was not upset by −1 or the timer. ✓ and Skip needed a hint, operators were sometimes mixed up, and the Versus score made the child anxious at first.
- Changes proposed for Increment 2–3: more visible ✓ and Skip (1), a more prominent correct answer (2), clearer operators (6), and an option to hide the computer's score in Versus (7, needs a decision). Check the slowdown after wrong answers in the data (4).
- Reviewed by the parent on (date): 2026-12-08
