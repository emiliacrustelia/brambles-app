# Accessibility checklist: manual VoiceOver and TalkBack pass

Status: **pending human verification.** Nothing below has been run on a device. Automated checks (roles and labels in all four themes, reduce motion, font-scale caps, the once-a-minute announcement, contrast) live in `src/a11y/*.test.*`, `src/ui/**` and `src/theme/theme.contrast.test.ts`; this list covers what automation cannot (PLAN §9.7, §10.1, §15 P5).

How to fill it in: for each device and theme, write Pass, Fail (with a note) or N/A in the result columns. Run the whole list once per theme (Squared Paper, Cairn, Lantern Hour, Sunny Squares): set the theme from Parent area, Profiles, Look. Devices: one iPhone (VoiceOver) and one Android phone (TalkBack).

Device / OS / build: ______________________  Tester: ______________  Date: __________

## 1. Play screen, screen reader on

| # | Check | VoiceOver | TalkBack |
| --- | --- | --- | --- |
| 1.1 | After the 3-2-1 the new problem is announced politely in words ("21 minus 9"), without stealing focus from the keypad | | |
| 1.2 | Swipe order: Pause, timer, score, problem, answer, feedback, Skip, keypad (1 to 9, Delete, 0, Check answer) | | |
| 1.3 | Keys read "7", "Delete", "Check answer"; Check answer reads as dimmed until a digit is typed | | |
| 1.4 | Skip reads "Skip"; Pause reads "Pause" | | |
| 1.5 | Focusing the timer reads the time left ("2 minutes 14 seconds left"); it is never read on its own while playing | | |
| 1.6 | Sprint and Versus: one polite "N minutes left" a minute, at exact minute marks only; none in Countdown | | |
| 1.7 | Ring theme (Lantern Hour): the ring is a button reading "Pause", hint "Timer ring, ... left" | | |
| 1.8 | Right answer announces "Right, plus 3"; wrong "Answer: 56. Minus 1"; skipped and ran-out announce the answer and 0 points; each exactly once | | |
| 1.9 | Versus: score row reads "You 12, Name 9. You are ahead." and the leader is also marked with a chevron | | |
| 1.10 | Countdown: "Problem 8 of 20" is readable; no timer starts before the 3-2-1 ends | | |
| 1.11 | Paused overlay: focus moves into it; Resume and End game reachable; End game asks for confirmation; pause-cap message is read | | |
| 1.12 | A whole game can be finished by touch exploration alone, then the results screen opens | | |

## 2. Results, history and fact maps

| # | Check | VoiceOver | TalkBack |
| --- | --- | --- | --- |
| 2.1 | Results: heading, points ("... points"), record line, each stat row reads "label: value" | | |
| 2.2 | Practise list rows read fact in words, time and outcome ("7 times 8, slow, wrong") | | |
| 2.3 | Charts read one summary sentence; the table toggle shows a readable table, one row per swipe | | |
| 2.4 | Heat-map cells read "7 times 8, Quick" (status in words, seconds when shaded); "÷ 0 is not used" band has no stops | | |
| 2.5 | Opening a cell sheet moves focus into it; the open cell reads as selected; Close returns focus | | |
| 2.6 | History rows read title, date and points; the setup filter reads as a radio group | | |

## 3. Setup and parent area

| # | Check | VoiceOver | TalkBack |
| --- | --- | --- | --- |
| 3.1 | Countdown setup shows the hint to use 10 s or more when a screen reader is on (A24), and not when it is off | | |
| 3.2 | Steppers read "label, value" with Increase and Decrease; toggles and segmented controls read their state | | |
| 3.3 | Gate challenge is readable and answerable without sight; wrong answers give a calm message | | |
| 3.4 | Theme picker: each theme's name and selection state is read; previews do not trap focus | | |

## 4. Text size

Set Dynamic Type (iOS, Accessibility sizes, largest) and Font size plus Display size (Android, largest).

| # | Check | iOS | Android |
| --- | --- | --- | --- |
| 4.1 | Parent screens and lists (setup, profiles, settings, data, history, fact-map list): text grows to about 200%, nothing clipped or overlapping, buttons still 48 pt, content scrolls | | |
| 4.2 | Side-by-side labels stack or wrap at large sizes instead of shrinking | | |
| 4.3 | Play screen: numerals, labels and keys stop at 1.3x; keypad, Skip and Check answer stay on screen and do not move | | |
| 4.4 | Results and charts remain readable at the largest size | | |

## 5. Reduce motion

Turn on Reduce Motion (iOS) or Remove animations (Android). Check in each theme.

| # | Check | iOS | Android |
| --- | --- | --- | --- |
| 5.1 | 3-2-1: numbers fade only, no scale | | |
| 5.2 | Answer feedback: no hop, drawn mark or movement; a fade or nothing | | |
| 5.3 | Key presses show the pressed state without sliding | | |
| 5.4 | Timers: Countdown's bar steps instead of sweeping; no loop anywhere | | |
| 5.5 | Score changes appear instantly or fade (theme `reducedMotion`) | | |
| 5.6 | Screen transitions are fades or instant | | |
| 5.7 | Toggling the setting while a screen is open takes effect without a restart | | |

## 6. Colour and contrast

| # | Check | Result |
| --- | --- | --- |
| 6.1 | Greyscale or Colour filters on: right, wrong, skipped and ran-out are told apart by icon and text | |
| 6.2 | Heat-map: unseen is dashed or inset, unreliable is hatched, shaded cells follow the lightness ramp | |
| 6.3 | Timer bar is visible against its track in every theme (Sunny Squares needs the designer's fix, see below) | |
| 6.4 | Nothing flashes, nothing is red, nothing loops | |

Known item for the designer (PLAN §9.7): Sunny Squares `progressFill` on its track measures 1.67:1 (needs 3:1). The m:ss readout carries the same information, so this does not block the pass, but it needs designer sign-off.

## Notes and failures

| Item | Device / theme | What happened | Follow-up |
| --- | --- | --- | --- |
| | | | |
