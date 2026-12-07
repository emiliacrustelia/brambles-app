# Placeholders (stream 03d)

Everything in this folder is a stand-in for work from other streams. The merge step deletes the
folder and points imports at the real modules:

- `theme.ts` -> 03c `useTheme` / `ThemeProvider`.
- `ui.tsx` -> 03c primitives (Screen, Button, Chip, Stepper, Segmented, Keypad).
- `config.ts` -> 03a `src/engine/config.ts` (`configKey`, `validateConfig`).
- `services.ts` -> 03b real repositories and the app root providers (default is in-memory).
