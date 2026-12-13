# Accounts and credentials (A37, PLAN §11.6)

Whoever controls these accounts controls the code on children's devices. Set up the first block on day 1, before the first `npm install`; finish the store-side block before submission (Increment 4). Claude never sees passwords, tokens or keystores; the humans do these steps.

## Day 1

- [ ] Apple Developer Program enrolled (individual or organisation; organisation needs a D-U-N-S number and takes longer). *2026-12-06: individual enrollment submitted; blocked on identity verification.*
- [x] Expo account (or organisation) for EAS Build and Submit. *2026-12-06: account and organisation ready.*
- [ ] Google Play Console developer account. Note whether it is a new personal account: those must run a closed test (12 testers for 14 days at last check; verify the current rule) before production access (§11.3). *2026-12-06: not created yet; account type undecided. Needed before day 8 (closed test).* *2026-12-12: personal account chosen; the closed test is not possible, so the Android store release is on hold (developer).*
- [x] GitHub account and a private repository for this project. *2026-12-06.*
- [ ] Phishing-resistant MFA (passkeys or hardware security keys; no SMS codes) on Expo, Apple, Google Play, GitHub and the domain registrar. *2026-12-06: Expo done. 2026-12-07: GitHub done (developer confirmed). Still to do: Apple, Google (when created), registrar (when there is a domain).*
- [x] No long-lived tokens on developer machines. Log in to EAS interactively (`eas login`) on the dev machine; the CI token is separate (below). *2026-12-06: confirmed none stored.*

## Before the first CI build (Increment 1)

- [ ] One Expo robot token, stored as a GitHub **environment** secret (`EXPO_TOKEN`) with a required reviewer, used only by the release workflow.
- [ ] Anything a build needs at build time is an EAS secret variable. Nothing secret in the repository, `eas.json` or `app.config.ts`.
- [ ] Branch protection on `main`: pull requests required, CI checks required, no force pushes.

## Before store submission (Increment 4)

- [ ] Play App Signing enabled; an offline copy of the upload keystore, and a tested restore of that copy.
- [ ] Google Play managed publishing on; App Store releases set to manual, so an approved build cannot go live without a person.
- [ ] Privacy-policy domain: registrar lock and auto-renew.

## Every quarter and before each release

- [ ] Confirm MFA on all accounts; review the user lists in App Store Connect, Play Console, Expo and GitHub.
- [ ] Rotate the App Store Connect API key and `EXPO_TOKEN`.
- [ ] Rehearse the keystore restore.
