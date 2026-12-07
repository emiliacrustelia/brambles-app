---
name: inc4-05-release-verification
description: Increment 4, after streams 1-3 merge. The A44 release verification gate on release-candidate artifacts - permission/plist/entitlement assertions, privacy-report diff against a golden file, SDK and binary scan, MobSF, zero-network run, log and backup checks, dependency re-audit - automated where possible.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i4-05 · Release verification gate (Increment 4)

Run as **release-engineer**, with a final pass by the **test-and-security-reviewer**. Branch `release/i4-05-verify`.

## Goal

Prove on the actual release-candidate binaries that the privacy promise holds: no network, no extra permissions, no third-party SDKs, no child data in logs or backups, no dev code in production.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §1.2 A44, A45; §6.12 Release verification; §6.13 "Did a dev error sneak into production?" table and store-console notes; §11.5; §13.8 in full; §14.3 Security bullets and "Release gate"; `docs/threat-assessment.md` §6.

## Inputs and dependencies

- i4-01…03 merged; production-profile builds of the release candidate for both platforms (asks).

## Do

1. Artifact assertions (extend `scripts/check-permissions.mjs` artifact mode if needed): AAB/APK permissions equal the allowlist, not debuggable, no cleartext, only the launcher activity exported, FileProviders not exported; IPA Info.plist without usage strings, background modes, `CADisableMinimumFrameDuration`, arbitrary loads or file-sharing keys; entitlements without iCloud, app groups, push or associated domains; no `embedded.mobileprovision` in App Store builds; `__DEV__`, E2E flag and dev-client modules absent; provenance (bundle ID, git SHA, build number, EAS build ID) consistent.
2. Privacy manifest and report: generate the Xcode privacy report from the release archive (human on a Mac), expect no tracking and no collected data types, check required-reason codes, commit it as `release/golden/privacy-report.*` and diff on every release.
3. SDK scan: autolinking list, `Podfile.lock` and the Gradle release classpath against the native-module allowlist; string-scan binaries for analytics, ads or crash SDK names; `expo-updates`/`EXUpdates` absent; check Play Console SDK insights (human).
4. MobSF (self-hosted, human runs it) on the AAB and IPA; document expected findings (no pinning, no root detection, Hermes bytecode) and act on the rest.
5. Zero-network proof: iOS App Privacy Report plus a proxied run through the full Maestro suite, export and restore (human); the Android airplane-mode flow 7.
6. Logs and backups: no nicknames in `logcat` or Console.app during a full flow; `adb shell bmgr backupnow` includes only the SQLite folder; exports gone after sharing.
7. Symbols (§6.13): keep iOS dSYMs per build, upload R8 mapping and native debug symbols to Play Console, keep each build's Hermes source map as an artifact keyed by EAS build ID; write `docs/TRIAGE-RUNBOOK.md` (Organizer crashes per build, Android vitals against 1.09% crash and 0.47% ANR thresholds, weekly look, parent-sent reports).
8. Re-run the dependency audit, `npx expo install --check` and `npx expo-doctor`; re-check the advisories named in §13.4.
9. `docs/RELEASE-VERIFICATION.md`: each check, evidence, result, sign-off.

## Contracts to honour

All; no code changes except fixes with tests.

## Tests to write

Failing fixtures for each automated release check (debuggable build, E2E flag, provenance mismatch, extra permission), so the gate itself is tested.

## Acceptance criteria

- Every check in `docs/RELEASE-VERIFICATION.md` passes or has a documented, human-accepted exception; reviewer verdict "ship".

## Do not

- Accept a network request, an extra permission, or an unknown SDK as an exception.

## Report back and update progress

Check table with results and evidence paths, exceptions, fixes. Update PROGRESS.md i4-05.

Notes from the user: $ARGUMENTS
