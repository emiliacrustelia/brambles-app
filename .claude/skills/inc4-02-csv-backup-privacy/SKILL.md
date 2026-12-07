---
name: inc4-02-csv-backup-privacy
description: Increment 4, stream 2. CSV results export with formula escaping and RFC 4180 quoting, Android backup rules via a config plugin plus WAL checkpoint on background, and the privacy policy (in-app screen and hosted text) including the diagnostics-report sentence.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i4-02 · CSV export, backup rules, privacy policy (Increment 4)

Run the data parts as **persistence-dev** and the config plugin as **release-engineer** on branch `stream/i4-02-csv-backup` (own worktrees; `npm ci`), or one session `claude --worktree i4-02-csv-backup`.

## Goal

Parents can export results as a safe CSV; OS backups contain only the encrypted database; the privacy policy states exactly what the app does.

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §1.2 A43, A44; §7.5 CSV and Export hygiene; §6.7 Backup rules (A44) and OS backups; §11.1, §11.4 (policy contents), §8.2 Privacy policy; §14.3 Security "CSV (A43)" bullet; `docs/threat-assessment.md` §4.4 (backup rules XML) and the T-rows on exports and backups.

## Inputs and dependencies

- v0.3 merged; share adapter from i2-05.

## Files to create

- `src/db/backup/csvEscape.ts` and `exportCsv.ts` (`mathfacts-attempts-YYYY-MM-DD.csv`, one row per attempt with the §7.5 columns; text cells starting with `=`, `+`, `-`, `@`, tab, CR or LF get a leading `'`; every cell RFC 4180 quoted as needed; numeric columns exempt), behind the step-up challenge, cache directory, deleted after sharing, notice before sharing.
- `plugins/withBackupRules.ts`: explicit `allowBackup` (now `true`), backup rules for Android 12+ (`dataExtractionRules`) and Android 11 and lower (`fullBackupContent`) including only the SQLite folder with client-side encryption; `diagnostics.db`, undo snapshots, exports and caches never included. Register it in `app.config.ts` (asks; human review).
- `PRAGMA wal_checkpoint(TRUNCATE)` when the app goes to the background.
- iOS: confirm `UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace` stay absent.
- `app/parent/privacy.tsx` and `docs/PRIVACY-POLICY.md` (the hosted copy) with the eight §11.4 items, the diagnostics-report sentence (§6.13), the inbound-support-email wording "to confirm with counsel", effective date and contact email (from the client). Add the Privacy row to the parent dashboard.

## Contracts to honour

C5 read APIs, C8 share adapter. Permission allowlist unchanged.

## Tests to write

- CSV: nicknames starting `=`, `+`, `-`, `@`, tab, CR, LF; commas, quotes and newlines; an RFC 4180 parser reads back the original text (prefixed with `'` where needed); a points value of −1 is not prefixed.
- Backup rules: the generated XML includes only the SQLite folder with `clientSideEncryption`; `npm run check:permissions` still passes after prebuild.
- WAL checkpoint called on background (mocked).

## Acceptance criteria

- `npm run ci` green; CSV opens as text in a spreadsheet for nicknames like `=1+1` and `@SUM(1)` (manual check by the human); on Android, `adb shell bmgr backupnow` includes only the SQLite folder (manual, §13.8); the client approves the privacy policy text.

## Do not

- Write exports outside the cache directory; claim legal compliance (counsel review is deferred per A46).

## Report back and update progress

Branch and SHA, files, tests, manual checks, policy approval status. Update PROGRESS.md i4-02 (or include the row text in your report).

Notes from the user: $ARGUMENTS
