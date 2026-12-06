---
name: inc1-00-preflight-human-checklist
description: Increment 1, day 1, first command. Walks the humans through prerequisites, accounts, MFA and contract approval, checks the local toolchain, and records results in docs/PROGRESS.md. Installs nothing.
argument-hint: "[optional: what is already done]"
disable-model-invocation: true
---

# 00 · Preflight human checklist (Increment 1, day 1)

## Goal

Make sure the people and accounts are ready before any code or dependency arrives, and start the slow human tasks (Apple enrollment can take a day or two) so they run in parallel with `/inc1-01-bootstrap-p0`.

## Read first

- `docs/ACCOUNTS.md` (A37, from PLAN §11.6).
- PLAN §6.2 (toolchain versions), §11.2–§11.3 (store programmes), §13.5 (why MFA and no tokens matter). Use `docs/PLAN-INDEX.md` for line numbers.
- README "Prerequisites".

## Inputs and dependencies

None. This is the first command. It is safe to run before `git init`.

## Do

1. **Check the toolchain (read-only commands only):**
   - `node --version`: must be an even-numbered release supported by SDK 58: 22.13+, 24.3+ or 26+ (PLAN §6.2). Odd-numbered Node is not supported.
   - `npm --version`: must be 11.10 or later, because `.npmrc` uses `min-release-age` (A36). If older, tell the human to update npm themselves; do not run the install.
   - `git --version`; `git rev-parse --is-inside-work-tree` (if not a repo, tell the human to run `git init` and make a first commit of the kit before `/inc1-01-bootstrap-p0`).
   - Whether `eas --version` works. If not, note that `/inc1-01-bootstrap-p0` will pick an exact EAS CLI version for the human to install.
   - Xcode and Android Studio are optional: EAS builds in the cloud. Note whether they exist (simulators help but are not required).
2. **Walk the human through each item below, one group at a time.** Ask them to confirm; never ask for passwords, tokens or codes, and never open account pages on their behalf.
   - Accounts: Apple Developer Program (enrollment submitted today), Expo account or organisation, Google Play Console (personal or organisation account; a new personal account needs a closed test with testers before production, §11.3), GitHub (a private repository for this project).
   - Security: phishing-resistant MFA (passkeys or hardware keys, no SMS) on Expo, Apple, Google Play, GitHub and the domain registrar (A37). No long-lived tokens on this machine.
   - Contract approval between client and developer (day 1 human task).
   - Devices: at least one iPhone and one Android phone for daily smoke tests; note models and OS versions. iPhones must be registered (UDIDs) for development builds on days 2–3, or the client uses TestFlight internal testing instead.
   - Open client decisions that affect Increment 1, from PLAN §16.2: confirm the §1.2 assumptions (especially A2, A4, A7, A13, A15), the running score (A3), and the NPC presets as specified. Record answers; if unanswered, the plan's assumptions stand.
3. **Record** in `docs/PROGRESS.md`: tick the day-1 human checkpoints that are done, add notes for the rest (who, when), set step 00 to `done` (or `in progress` if Apple enrollment or MFA is still pending), and fill in `docs/ACCOUNTS.md` checkboxes the human confirmed.

## Contracts to honour

None yet. Do not create code, `package.json` or `.npmrc` here (that is `/inc1-01-bootstrap-p0`, which must create `.npmrc` before the first install).

## Tests to write

None.

## Acceptance criteria

- Toolchain versions recorded; Node and npm meet the minimums, or the human knows what to update.
- Apple enrollment submitted, MFA on every account confirmed (or a dated plan to finish it today), contract approval status recorded.
- `docs/PROGRESS.md` and `docs/ACCOUNTS.md` updated.

## Do not

- Install anything (no `npm install`, `npx`, `brew`, global CLIs).
- Ask for or store credentials, recovery codes, keystores or tokens.
- Mention or suggest third-party analytics, crash or ad services.

## Report back

A short table: item, status, owner, due. Then: "Next: `/inc1-01-bootstrap-p0`" (it can start now while Apple enrollment is pending).

Notes from the user: $ARGUMENTS
