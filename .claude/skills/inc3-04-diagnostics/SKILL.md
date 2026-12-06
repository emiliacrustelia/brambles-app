---
name: inc3-04-diagnostics
description: Increment 3, stream 4. O1 error diagnostics with no network (A45, PLAN 6.13) - typed taxonomy, allowlist scrubber, fingerprinting, capped diagnostics.db log, capture points (global handler, rejection tracking, error boundaries, typed-error adapters, dev-in-production self-check) and the gated parent Diagnostics screen with a parent-sent report.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i3-04 · Error diagnostics, O1 (Increment 3)

Run the pipeline as **persistence-dev** (own worktree; `npm ci`; branch `stream/i3-04-diagnostics`) and, after the event schema lands on that branch, the screen as **ui-dev** on the same branch; or one session `claude --worktree i3-04-diagnostics`.

## Goal

The app records its own errors on the device without any child data, a parent can view them and choose to send a scrubbed report from their own mail app, and the app still sends nothing over the network (A45, A46; S2, A17, A38 stand).

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §6.13 in full (taxonomy, capture points, local log, allowlist, never-stored list, fingerprint, native module overview, parent screen, release gate, limits, changes elsewhere, open items).
- PLAN §14.3 "Diagnostics pipeline (A45, §6.13)" bullets (scrubbing, log caps, capture, report export, release gate), §11.4 item 3, §13.3 rows on logs.
- `docs/telemetry-options.md` sections "Event schema and privacy rules", "Shared client-side pipeline", "Parent Diagnostics setting", "O1" (the decision at the top governs: O1 only, no network).
- Contracts: `src/errors/codes.ts` (C9).

## Inputs and dependencies

- v0.2 merged. The native module (i3-05) depends on this stream's event schema: merge the schema and scrubber early in a first PR.

## Files to create

- `src/diagnostics/schema.ts` (the fixed event schema: schema version, UTC minute, build environment, app version, build number, git SHA, EAS build ID, platform and OS major.minor, device class, kind, code, severity, 16-hex fingerprint, up to 20 bundle-relative frames, route template without params, enum/bucket context, counters), `scrubber.ts` (builds events only from allowed fields; drops free text including `Error.message`, paths, URIs, identifiers; counts `dropped`), `fingerprint.ts` (typed: kind + code + site constant; untyped: kind + error class + top 5 frames), `log.ts` (separate `diagnostics.db` in the cache directory; 200 events or 256 KB; merge by fingerprint with count and first/last seen; 30-day expiry; in-memory fallback when a write fails).
- Capture points: `ErrorUtils.setGlobalHandler` chained to React Native's handler with `isFatal` kept; Hermes rejection tracking (spike the exact hook, §6.13 open items); a root error boundary and an `ErrorBoundary` export on each expo-router route (calm fallback screen); typed-error adapters around repositories, files and permissions; a production `invariant()` that records instead of throwing; the startup dev-in-production self-check (`__DEV__`, E2E flag, dev-client module, debuggable, provenance mismatch). Every handler is try/catch and never blocks play.
- `app/parent/diagnostics.tsx` (gated): status line ("3 problems recorded since 1 December"), view details with the exact payload, **Send a report** (JSON in the cache directory, share sheet to the parent's mail app and the support address, deleted after sharing, A43), **Clear diagnostics**. Delete all (Increment 4) must also empty `diagnostics.db`.
- Privacy policy sentence about the optional report is added in Increment 4 with the policy text (§11.4); note it in PROGRESS.md.

## Contracts to honour

C9 codes (add codes through the integration owner), C8 share adapter. No network module, no third-party SDK.

## Tests to write

- Scrubbing property test with marker nicknames (bidi, zero-width, emoji), card IDs, answers and settings: no stored event and no report contains a marker; fixture events with a nickname in a message, a path in a frame, a device name in context are dropped and counted.
- Log caps: 201 events leave 200; over 256 KB evicts oldest; same fingerprint merges; 30-day expiry (fake clock); failing write keeps the event in memory; Clear empties the log.
- Capture: an injected throw, an unhandled rejection and a render error each reach the log once, scrubbed; the global handler calls the previous one with `isFatal`; a throwing handler never reaches the app.
- Dev-in-production detectors fire on fixtures and stay silent on a production build.
- Report: built from a database full of marker nicknames contains none of them; written to cache, previewed, deleted after sharing; the screen redirects to the gate when locked.

## Acceptance criteria

- `npm run ci` green; on a phone, a forced JS error appears in the Diagnostics screen and a report can be sent from the parent's mail app; airplane mode changes nothing.

## Do not

- Add any network path, Sentry or any crash SDK (the client excluded Sentry everywhere, A46), identifiers, locale, time zone or precise play times.

## Report back and update progress

Branch and SHA, PRs, tests, the Hermes hook found, open §6.13 items still unverified. Update PROGRESS.md i3-04 (or include the row text in your report).

Notes from the user: $ARGUMENTS
