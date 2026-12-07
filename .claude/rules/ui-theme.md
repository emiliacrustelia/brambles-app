---
paths:
  - "src/ui/**"
  - "src/theme/**"
  - "src/features/**"
  - "app/**"
---

# UI and theme rules (PLAN §8.2, §9, §10)

- Read every colour, font, radius, size and duration from the theme (`useTheme()`, `useThemedStyles()`); never hard-code them. `src/theme/themes.ts` is the designer's file, verbatim: never edit it.
- Variant components follow the props in `src/ui/variants/types.ts` and render through a registry typed `Record<Variant, Component>` (§9.3). Sunny Squares is built first; its variants are the reference implementation.
- Calm by default: no red timers, no flashing, no confetti, nothing loops; neutral "Answer: 56"; never colour alone (icons, hatching, chevrons, text). Keypad, Skip and ✓ stay in the same place in every theme.
- Accessibility from the start: roles and labels on every control ("7", "Delete", "Check answer", "Skip", "Pause"), 48 pt minimum targets, problems spoken in words (§3.3, §10.1).
- All user-facing strings go in `src/i18n/en.ts`. No links out from the child area; `Linking` only under `app/parent/`.
- Screens read persistent data through repository functions and `useDbQuery`; do not mirror the database in Zustand (§6.5).
