<!-- CONTRACT (see docs/CONTRACTS.md). Change only through the integration-owner agent. -->

# Route map (contract C11)

Every expo-router path (PLAN §6.3, §6.6, §8.1, §8.2), its params and whether it is behind the parental gate. The route files in `app/` are this list in code; a route added or removed is a contract change.

- **Params** are strings in the URL. IDs are positive integers in decimal; a screen that gets a malformed or unknown ID goes back to `/`, and never shows another profile's data.
- **Gated** routes live under `app/parent/`. `parent/_layout.tsx` checks `appStore.gateUnlockedUntil` on mount, on focus and when the idle timer expires, and redirects to `/gate?returnTo=…` when locked (§6.6, A15).
- **Error boundaries (§6.13, C11 v4).** The root layout and every route file export an expo-router `ErrorBoundary`. It records `RENDER_ERROR` with the route template only (parameters stripped, so no profile, card or game ID), never `Error.message`, and shows a calm "Something went wrong" screen with a way back to `/`. Adding the export is not a route change.
- **Safe mode is not a route (C11 v6, §6.7, A41).** `AppStartup` renders it in place of the navigator, so no path reaches it, and it is left only through a fresh startup (Try again, or after one of its actions). Its gated actions (export the raw database after a WAL checkpoint, restore the pre-restore snapshot, delete all data) ask the six-digit step-up challenge inline, because `/gate` and the services are not available; the persisted cooldown applies when the settings table can be read.
- **Deep links (A40).** `app/+native-intent.tsx` rewrites every inbound path to `/` in production builds; development builds pass paths through for the dev client.

## Routes

| Path | File | Params | Gated | Built in | Notes |
| --- | --- | --- | --- | --- | --- |
| `/` | `app/index.tsx` | none | no | Inc 1 (03d) | Profile picker, Sunny Squares (`defaultThemeId`). 0 profiles → `/welcome`; exactly 1 profile → that child's home at launch (§8.2) |
| `/welcome` | `app/welcome.tsx` | none | no | Inc 1 (03d) | First run only, until `onboarding_done` is set |
| `/gate` | `app/gate.tsx` (modal) | `returnTo?`: internal path; `stepUp?`: `delete_all` \| `restore` \| `delete_profile` \| `reset` \| `export` | no | Inc 1 (03d) | `returnTo` must be `/parent` or a path under `/parent/`; anything else falls back to `/parent` (A40). `stepUp` asks the six-digit challenge and grants that one action, even when unlocked (A39). Cooldown persisted (A39) |
| `/child/[profileId]` | `app/child/[profileId]/index.tsx` | `profileId` | no | Inc 1 (03d) | Child home: cards, Play again (A2: the child starts saved cards without the gate) |
| `/child/[profileId]/themes` | `app/child/[profileId]/themes.tsx` | `profileId` | no | Inc 3 (i3-01) | Theme picker, also reachable from profile edit (§8.2) |
| `/child/[profileId]/progress` | `app/child/[profileId]/progress/index.tsx` | `profileId` | no | Inc 1 (05) | History per mode; charts in Inc 2 (i2-03) |
| `/child/[profileId]/progress/facts` | `app/child/[profileId]/progress/facts.tsx` | `profileId`; `op?`: `add` \| `sub` \| `mul` \| `div` (default `add`) | no | Inc 2 (i2-02) | Fact maps; an invalid `op` falls back to the default |
| `/child/[profileId]/results/[gameId]` | `app/child/[profileId]/results/[gameId].tsx` | `profileId`, `gameId`; `from?`: `history` | no | Inc 1 (04, 05) | Reached by `router.replace` from play (§6.6). `from=history` shows Back only (§8.2). The game must belong to the profile |
| `/play/[gameId]` | `app/play/[gameId].tsx` | `gameId` | no | Inc 1 (03c static preview, 04) | One engine-driven screen: countdown, answering, feedback, paused (§6.6). Swipe-back off; Android Back sends `PAUSE`. Only an `in_progress` game opens |
| `/parent` | `app/parent/index.tsx` | none | yes | Inc 1 (03d) | Dashboard |
| `/parent/setup/[profileId]` | `app/parent/setup/[profileId].tsx` | `profileId` | yes | Inc 1 (03d) | Game setup; Custom NPC (i2-04) and Practice focus (i2-01) in Inc 2 |
| `/parent/profiles` | `app/parent/profiles/index.tsx` | none | yes | Inc 1 (03d) | Profile list |
| `/parent/profiles/new` | `app/parent/profiles/new.tsx` | none | yes | Inc 1 (03d) | Add a child (at most 8, A22) |
| `/parent/profiles/[profileId]` | `app/parent/profiles/[profileId].tsx` | `profileId` | yes | Inc 1 (03d) | Edit; theme row and sound in Inc 3; Reset progress and Delete profile in Inc 4 (i4-01): step-up (`reset`, `delete_profile`), then a 3 s hold naming the consequence; after Delete it goes to `/parent/profiles` |
| `/parent/settings` | `app/parent/settings.tsx` | none | yes | Inc 1 (03d) | Sound and haptics per child, app version, Lock |
| `/parent/data` | `app/parent/data.tsx` | none | yes | Inc 2 (i2-05 export), Inc 4 (i4-01 restore, reset, delete, undo; i4-02 CSV) | Step-up before export, restore, reset, delete (A39). The restore preview, hold-to-confirm, restore errors, the child chooser for Reset and **Undo last change** (24 h, A39) are states of this screen, not routes (C11 v6). Undo needs the unlocked gate but no step-up (A39 lists none) |
| `/parent/privacy` | `app/parent/privacy.tsx` | none | yes | Inc 4 (i4-02) | In-app privacy policy (§11.4), reached from the dashboard's Privacy policy row (§8.2) |
| `/parent/diagnostics` | `app/parent/diagnostics.tsx` | none | yes | Inc 3 (i3-04) | Diagnostics (§6.13), reached from the dashboard. Status line, View details (the exact report payload), Send a report (cache file, share sheet, file deleted after, A43) and Clear. The screen is `src/features/diagnostics/` |

## Layouts and special files

| File | Role |
| --- | --- |
| `app/_layout.tsx` | Providers, splash, open DB, migrate, sweep `in_progress` games, fonts, gate cooldown and AppState binding, last profile; safe-mode screen on an open or migration failure, or when the `restore_in_progress` marker is found set (`RESTORE_INTERRUPTED`, A41) (§6.7, §8.2 Startup). The sequence is `src/features/startup/` |
| `app/+native-intent.tsx` | Rewrites inbound paths to `/` in production (A40) |
| `app/child/[profileId]/_layout.tsx` | `ThemeProvider` for the profile (§9.4) |
| `app/play/_layout.tsx` | Full-screen stack, gestures off, keep-awake (§6.6, §6.11) |
| `app/parent/_layout.tsx` | Gate guard; the unlock clears on leaving `parent/*`, on background, or after 5 min idle (A15). The app's own share sheet and document picker are not leaving: on Android, where they background the app, the parent returns to the same screen and state unless they were away over 5 min or went elsewhere (C6 v2, developer decision 2026-12-13) |
