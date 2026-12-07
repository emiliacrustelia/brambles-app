# src/platform

Adapters over device APIs: clock, AppState, haptics, keep-awake, frame rate, share, sound, document picker (PLAN §6.1, §6.9–§6.11). `types.ts` is contract C8. `log.ts` is the only place allowed to use `console`, and only in development builds. Every change here needs the `human-reviewed` PR label.
