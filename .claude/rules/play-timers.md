---
paths:
  - "src/state/**"
  - "src/platform/**"
  - "src/engine/game/**"
  - "src/ui/game/**"
  - "src/ui/variants/Timer/**"
  - "src/features/play/**"
  - "app/play/**"
---

# Play loop, timers and pause (PLAN §2.5, §6.5, §6.9, §6.11; A4, A6, A7, A31–A34)

- One engine wake-up timer (`scheduleWake`) and display timeouts set for the next visible change. No `setInterval` anywhere in play code (A33).
- Sprint and Versus timers step 4–10 times a second (default 5) and animate `transform` (scaleX, rotation, `strokeDashoffset`), never `width` (A31). Countdown's per-problem timer may run continuously.
- Leaving the `active` AppState sends `PAUSE`; nothing auto-resumes. Pause voids the problem on screen; the cap is 10 minutes of wall-clock pause, negative deltas count as 0 (§2.5).
- Keep-awake only during countdown and play. Haptics only for correct and time-up, lightest style, never on keys or wrong answers, gated by `haptics_on` (A34).
- **Any change in these paths needs human review** (PR label `human-reviewed`), per the delivery guardrails.
