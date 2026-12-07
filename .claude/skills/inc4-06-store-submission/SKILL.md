---
name: inc4-06-store-submission
description: Increment 4, days 37-40. Production builds, the store-side account controls, App Store Connect (Kids Category, age band, privacy label, review notes, screenshots) and Play Console (target audience, Families, Data safety, content rating), EAS Submit with the human present, tag v1.0.0.
argument-hint: "[optional notes]"
disable-model-invocation: true
---

# i4-06 · Store submission (Increment 4, days 37–40)

Run in the main session with the **release-engineer**; the humans operate App Store Connect and Play Console. Every `eas build`, `eas submit` and credentials command is approved by the human at the moment it runs.

## Goal

Both builds submitted for review with complete, accurate metadata; nothing goes live without a person (managed publishing, manual App Store release).

## Read first (`docs/PLAN-INDEX.md`)

- PLAN §11.2 (Apple Kids checklist), §11.3 (Google Play Families checklist), §11.6 store-side items, §11.1 and §6.13 open items on the privacy label and Data safety, §15 P8 row, §16.2 questions 2 and 9.
- `docs/ACCOUNTS.md`, `docs/RELEASE-VERIFICATION.md`, `docs/PRIVACY-POLICY.md`.

## Inputs and dependencies

- i4-04 and i4-05 done; client answers on age bands, app name, privacy-policy URL and contact, account type; closed test complete.

## Do

1. **Accounts (A37):** Play App Signing with an offline upload-keystore copy and a tested restore; managed publishing on; App Store release set to manual; registrar lock and auto-renew on the policy domain (human; tick `docs/ACCOUNTS.md`).
2. **Builds:** version 1.0.0; `eas build --profile production --platform all` (asks); permission check and the A44 gate on these exact artifacts.
3. **App Store Connect (human, Claude drafts text in `docs/store/`):** Kids Category with one age band; privacy policy URL; App Privacy answers (the "Data Not Collected" interpretation for the parent-sent diagnostics report is an open item without legal review, A46: show the client §11.1 and §6.13 and record their decision before filling the form); age-rating questionnaire; export compliance (`ITSAppUsesNonExemptEncryption = false`); review notes explaining the gate (type the number shown in words; step-up uses six digits); iPhone and iPad screenshots (from the e2e flow 5 screenshots or a capture session).
4. **Play Console (human, drafts in `docs/store/`):** target audience children only (for example 6–8 and 9–12); Families policy; Data safety (no data collected or shared, deletion in app; same open item, same decision record); ads declaration (none); IARC content rating; reviewer instructions for the gate; production release after the closed test, staged rollout configured.
5. **Submit** with EAS Submit (interactive, asks) or by upload; answer review questions within a day; never auto-release.
6. Tag `v1.0.0` (push asks); final release notes; PROGRESS.md complete; schedule the quarterly account checks (§11.6).

## Contracts to honour

All; no code changes except reviewer-requested fixes with tests (and a new verification pass for any rebuilt artifact).

## Tests to write

None beyond fixes; re-run `npm run ci` and the A44 gate on any rebuilt artifact.

## Acceptance criteria

- Both builds submitted; review questions answered within a day; phased release configured (PLAN §15 P8); `docs/ACCOUNTS.md` store-side items ticked.

## Do not

- Run `eas submit` non-interactively or without the human; enter credentials; describe the app as collecting nothing until the client has decided the open privacy-label item.

## Report back and update progress

Submission IDs, metadata drafts location, decisions recorded, reviewer questions and answers. Update PROGRESS.md (Increment 4 complete).

Notes from the user: $ARGUMENTS
