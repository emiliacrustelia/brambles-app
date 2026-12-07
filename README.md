# Math Facts Game · Claude Code starter kit

This kit lets you build the Math Facts Game (an offline React Native + Expo SDK 58 app that helps a child learn + − × ÷ facts for 0–12) with Claude Code, step by step, by typing slash commands. You do not copy or paste prompts: each step is a project skill in `.claude/skills/`, with the plan, contracts, subagents, permissions and hooks already in place.

- **The plan** is `docs/PLAN.md`, the approved product and technical plan (decisions S1–S20 and A1–A46). It is the source of truth; every command cites its sections.
- **Delivery** follows the AI-parallel staggering agreed with the client: v0.1 in 7 calendar days, then three more increments to store submission around day 40.
- **Progress** is tracked in `docs/PROGRESS.md`; run `/next` at any time to see what to do.

## What is in the kit

```text
math-facts-game/
├─ README.md                 this file
├─ CLAUDE.md                 project memory, loaded every session (imports docs/CONTRACTS.md)
├─ .gitignore
├─ .claude/
│  ├─ settings.json          permissions, worktree base, hooks
│  ├─ hooks/                 after-edit.mjs, before-stop.mjs, guard-contracts.mjs (Node scripts)
│  ├─ rules/                 path-scoped rules: engine, data, ui-theme, play-timers, native-config
│  ├─ agents/                integration-owner, engine-dev, persistence-dev, ui-dev,
│  │                         test-and-security-reviewer, release-engineer, plan-scout
│  └─ skills/                one skill per step (00 … 07, inc2-*, inc3-*, inc4-*) and /next
├─ docs/
│  ├─ PLAN.md                the plan (live doc text), PLAN-INDEX.md (section → line)
│  ├─ CONTRACTS.md           the day-1 contracts and their change log
│  ├─ PROGRESS.md            step status, human checkpoints, smoke-test log, slips
│  ├─ DEPENDENCY-POLICY.md   supply-chain rules and the urgent-patch override
│  ├─ ACCOUNTS.md            account and credential checklist (A37)
│  ├─ SMOKE-TEST.md          the daily 10-minute on-device test
│  └─ threat-assessment.md, power-analysis.md, telemetry-options.md
└─ design/
   ├─ themes.ts              the designer's tokens (copied verbatim into the app on day 1)
   └─ ui_directions.html     the four visual directions (open in a browser)
```

PLAN.md and the papers mention their original locations (`/home/claude/plan/…`, `/home/claude/ui-options/…`). In this kit they are `docs/…` and `design/…`.

## Prerequisites

- **Node.js**, an even-numbered LTS release that Expo SDK 58 supports (22.13+, 24.3+ or 26+; PLAN §6.2), with **npm 11.10 or later** (needed for `min-release-age` in `.npmrc`). Check with `node --version` and `npm --version`.
- **git**, and a **GitHub** account with a private repository for CI and branch protection.
- **Claude Code**, current version, signed in: [setup and updating](https://code.claude.com/docs/en/setup).
- **Expo account** (EAS Build and Submit). The EAS CLI version is chosen and pinned on day 1.
- **Apple Developer Program** membership (enrol on day 1; approval can take a day or two).
- **Google Play Console** developer account (a new personal account needs a 12-tester, 14-day closed test before production; verify the current rule).
- **Phones**: at least one iPhone and one Android phone for daily tests (iPhones registered for development builds, or TestFlight internal testing).
- Phishing-resistant MFA on Expo, Apple, Google, GitHub and the domain registrar.
- macOS or Linux shell recommended (on Windows use WSL or Git Bash). Xcode and Android Studio are optional; builds run on EAS.

## Quick start

1. Unzip into an empty folder (or an empty git repository) and commit the kit:
   ```bash
   cd math-facts-game
   git init && git add -A && git commit -m "Add Claude Code kit"
   ```
2. Start Claude Code in that folder and accept the workspace-trust prompt (project permissions and hooks need it):
   ```bash
   claude
   ```
3. Type `/inc1-00-preflight-human-checklist`. After that, `/next` always tells you the next command.

## The command sequence

Run the commands in this order. "Parallel with" means the steps can run at the same time (in separate worktree sessions, or delegated by the launch command to subagents in their own worktrees). Plan phases P0–P8 (§15) are re-cut into these increments; see "How the plan maps to increments" below.

| # | Command | Increment / day | Can run in parallel with | Human checkpoint after |
| --- | --- | --- | --- | --- |
| 00 | `/inc1-00-preflight-human-checklist` | Inc 1 · day 1 | 01 (humans keep working on accounts) | Apple enrollment submitted; MFA on all accounts; contract approved |
| 01 | `/inc1-01-bootstrap-p0` | Inc 1 · day 1 | 00's human tasks | Review `.npmrc`, CI, permissions; merge; set branch protection; install the dev build |
| 02 | `/inc1-02-contracts` | Inc 1 · day 1 | the first EAS dev build | Read and approve `docs/CONTRACTS.md`; merge |
| 03 | `/inc1-03-streams-launch` | Inc 1 · days 2–3 | — (starts 03a–03d) | — |
| 03a | `/inc1-03a-engine` | Inc 1 · days 2–3 | 03b, 03c, 03d | Human review of deadline, timer and pause code |
| 03b | `/inc1-03b-persistence` | Inc 1 · days 2–3 | 03a, 03c, 03d | — |
| 03c | `/inc1-03c-ui-keypad-theme` | Inc 1 · days 2–3 | 03a, 03b, 03d | Glance at the keypad and play preview on a phone |
| 03d | `/inc1-03d-gate-profiles-setup` | Inc 1 · days 2–3 | 03a, 03b, 03c | Register iPhone UDIDs or set up TestFlight internal |
| 03z | `/inc1-03z-streams-merge` | Inc 1 · end of day 3 | — | Approve pushes and merges; CI green on `main` |
| 04 | `/inc1-04-npc-play-loop` | Inc 1 · day 4 | NPC subagent ∥ play loop (inside the step) | 10-minute smoke test (Sprint); review session and timer code |
| 05 | `/inc1-05-results-history-modes` | Inc 1 · day 5 | results ∥ Countdown/Versus wiring (inside the step) | Smoke test all modes; apply the slip rule if needed |
| 06 | `/inc1-06-device-hardening` | Inc 1 · day 6 | — | Smoke test; **the child plays** (playtest round 1) |
| 07 | `/inc1-07-release-v0.1` | Inc 1 · day 7 | — | Smoke test; **parent sign-off of v0.1** |
| i2-00 | `/inc2-00-kickoff` | Inc 2 · day 8 | — (starts the streams) | **Start the Google Play closed test** |
| i2-01 | `/inc2-01-adaptive-practice` | Inc 2 · days 8–12 | i2-02, i2-03, i2-04, i2-05 | Review the simulated-learner results |
| i2-02 | `/inc2-02-fact-maps` | Inc 2 · days 8–11 | i2-01, i2-03, i2-04, i2-05 | — |
| i2-03 | `/inc2-03-charts` | Inc 2 · days 8–11 | i2-01, i2-02, i2-04, i2-05 | — |
| i2-04 | `/inc2-04-custom-npc` | Inc 2 · days 8–9 | i2-01, i2-02, i2-03, i2-05 | — |
| i2-05 | `/inc2-05-json-export` | Inc 2 · days 9–11 | i2-01, i2-02, i2-03, i2-04 | — |
| i2-06 | `/inc2-06-release-v0.2` | Inc 2 · days 12–14 | — | Parent sign-off of v0.2 |
| i3-00 | `/inc3-00-kickoff` | Inc 3 · day 15 | — | Supply licensed sound files |
| i3-01 | `/inc3-01-themes-and-picker` | Inc 3 · days 15–20 | i3-02, i3-04 | Lantern Hour dim-room review |
| i3-02 | `/inc3-02-sound` | Inc 3 · days 15–17 | i3-01, i3-04 | — |
| i3-03 | `/inc3-03-accessibility` | Inc 3 · days 18–22 (after i3-01 merges) | i3-02, i3-04, i3-05 | VoiceOver and TalkBack pass |
| i3-04 | `/inc3-04-diagnostics` | Inc 3 · days 15–20 | i3-01, i3-02 | — |
| i3-05 | `/inc3-05-native-modules` | Inc 3 · days 18–22 (after i3-04's schema merges) | i3-01, i3-02, i3-03 | **Human review of native code** |
| i3-06 | `/inc3-06-release-v0.3` | Inc 3 · days 23–25 | — | Designer screenshot review; sign-off of v0.3 |
| i4-00 | `/inc4-00-kickoff` | Inc 4 · day 26 | — | Recruit playtest round 2; gather devices; keystore copy |
| i4-01 | `/inc4-01-restore-undo-delete` | Inc 4 · days 26–31 | i4-02, i4-03 | — |
| i4-02 | `/inc4-02-csv-backup-privacy` | Inc 4 · days 26–29 | i4-01, i4-03 | Client approves the privacy policy |
| i4-03 | `/inc4-03-maestro-e2e` | Inc 4 · days 26–32 | i4-01, i4-02 | — |
| i4-04 | `/inc4-04-device-matrix-power-playtest` | Inc 4 · days 31–35 | i4-05 | Playtest round 2; device matrix; drain test |
| i4-05 | `/inc4-05-release-verification` | Inc 4 · days 33–36 | i4-04 | MobSF, privacy report and zero-network run (on a Mac) |
| i4-06 | `/inc4-06-store-submission` | Inc 4 · days 37–40 | — | Store consoles, privacy-label decision, submission |
| — | `/next` | any time | anything | — |

From day 4 on, run the 10-minute smoke test (`docs/SMOKE-TEST.md`) every day and log it in `docs/PROGRESS.md`.

### Increment scope

- **Increment 1, v0.1 (7 days):** Sprint, Countdown and Versus (Easy/Medium/Hard); full scoring, pause and pause cap, records; keypad; Sunny Squares only; parental gate with a restart-surviving escalating cooldown (plus the step-up challenge component, `returnTo` allowlist and deep-link lockdown); profiles, game setup, saved game cards; results (points, record badge, counts, accuracy, slowest 10, misses); history list; haptics; the P0 security controls (A36 package-manager hardening and supply-chain CI, A37 account plan, A38 permission allowlist, A42 nickname constraint, lint bans). Migration 0001 has every column in the plan's data model, including the adaptive-practice inputs. Slip rules: if day 5 slips, history and slowest 10 move to Increment 2; if days 2–3 get tight, Sunny Squares' doodles and wobbly grid slip to week 2.
- **Increment 2 (days 8–14):** fact maps and heat maps, adaptive practice (§4), charts, custom NPC, JSON export; the Google Play closed test starts.
- **Increment 3 (to about day 25):** Squared Paper, Cairn and Lantern Hour plus the theme picker, sound, accessibility, O1 error diagnostics (§6.13, with the MetricKit/ApplicationExitInfo module), the Android 60 Hz module.
- **Increment 4 (to about day 40):** restore, CSV export, Maestro E2E, device matrix, playtest round 2, power drain test, store submission (Apple Kids Category, Google Play Families).

### Guardrails built into the kit

- **Contracts** (`docs/CONTRACTS.md`) change only through the `integration-owner` agent: a hook in the dev agents blocks edits to contract files, CLAUDE.md states the rule in every session, and `npm run check:contracts` fails a PR that changes a contract without a changelog row.
- **Human review** of timer, pause and native-module changes: CI's policy job fails such PRs without the `human-reviewed` label.
- **Engine tests from the first commit**: `npm run check:engine-tests` fails any engine module without a test; coverage threshold 95%.
- **CI must pass before any merge**: branch protection on `main` requires every job.
- **Daily on-device smoke test**: `docs/SMOKE-TEST.md`, logged in PROGRESS.md and reminded by `/next`.

### How the plan maps to increments

| Plan phase (§15) | Where it lands |
| --- | --- |
| P0 Setup and foundations | Inc 1 day 1 (`01`, `02`) |
| P1 Engine and NPC | Inc 1 (`03a`, NPC in `04`); adaptive selector Inc 2 (`inc2-01`); diagnostics core Inc 3 (`inc3-04`) |
| P2 Play UI | Inc 1 (`03c`, `04`, `06`); 60 Hz module and capture points Inc 3; playtest round 1 Inc 1 day 6 |
| P3 Parent area and setup | Inc 1 (`03d`: gate with A39 cooldown and step-up component, A40); Practice focus Inc 2; undo, reset, delete Inc 4; Diagnostics screen Inc 3 |
| P4 Results, history, fact maps | Results and history list Inc 1 (`05`); charts and fact maps Inc 2 |
| P5 Themes and accessibility | Inc 3; closed test starts earlier, in Inc 2 |
| P6 Data and compliance | JSON export Inc 2; restore, CSV, backup rules, privacy policy, release verification Inc 4; diagnostics hardening Inc 3–4 |
| P7 QA, E2E, playtest 2, polish | Inc 4 |
| P8 Store submission | Inc 4 |

Kit choices the plan leaves open (each is stated in the step that makes it): every SDK-matched native package is installed on day 1 so one development client covers Increments 1–2; `android.allowBackup` is `false` until Increment 4 adds the A44 backup rules; Increment 1 cards use Practice focus Off (the selector ships in Increment 2; their records stay valid); delete profile, reset and delete all arrive in Increment 4 with the undo snapshot; a small migration-generator script is preferred over the inactive Babel inline-import plugin.

## Running parallel streams

Streams always run in separate **git worktrees**, so their edits cannot collide. Commit the contracts to `main` first.

**Option A: subagents from one session.** Run the launch command (`/inc1-03-streams-launch subagents`, or an increment's kickoff). It passes each stream's skill text to the matching subagent (`engine-dev`, `persistence-dev`, `ui-dev`). These agents have `isolation: worktree`, so each works in its own temporary worktree, runs `npm ci`, commits on `stream/<id>` and reports its branch. The `integration-owner` then merges each branch through a pull request.

**Option B: one terminal per stream.**

```bash
claude --worktree 03a-engine        # then type /inc1-03a-engine
claude --worktree 03b-persistence   # then type /inc1-03b-persistence
claude --worktree 03c-ui            # then type /inc1-03c-ui-keypad-theme
claude --worktree 03d-gate          # then type /inc1-03d-gate-profiles-setup
```

Each session works in `.claude/worktrees/<name>/` on branch `worktree-<name>`. Choose "keep" when you exit so the branch survives until `/inc1-03z-streams-merge`. The same pattern works for every increment's streams.

**Option C: headless.** `claude -p --worktree 03a-engine --permission-mode acceptEdits "/inc1-03a-engine"`. Nothing can be approved interactively in `-p` mode, so anything outside the pre-approved list (installing packages, editing configs, pushing) is denied, which is what a stream should never do anyway. Headless runs do not clean up their worktrees; remove them after merging (`git worktree remove`).

Tips: each worktree needs its own `npm ci`; `.claude/worktrees/` is gitignored; `.claude/settings.json` sets `worktree.baseRef` to `"head"`, so new worktrees start from your current local `HEAD` (be on an up-to-date `main` before launching).

## Permissions and hooks (`.claude/settings.json`)

The settings are deliberately conservative. Personal overrides go in `.claude/settings.local.json` (not committed).

- **Allowed without asking:** `npm run typecheck|lint|test*|check*|ci`, `npm test`, `npm ci`, read-only npm queries (`ls`, `explain`, `audit`, `view`, `outdated`), `npx tsc|jest|eslint`, `node scripts/*`, read-only git plus `git add`, `git commit`, branch switching; file edits under `src/`, `app/`, `test/`, `e2e/`, `scripts/` and `docs/`; fetching official documentation sites.
- **Ask first:** installing or removing packages (`npm install`, `npx expo install`), `npx expo prebuild`, `create-expo-app`/`create-expo-module`, every `eas` and `gh` command, `git push|merge|rebase|reset`, `git worktree remove`, `curl`/`wget`, `rm -rf`, and edits to `package.json`, `.npmrc`, `app.config.ts`, `eas.json`, `.github/`, `.claude/` configuration, `modules/`, `plugins/`, `docs/PLAN.md`, `CLAUDE.md` and `src/theme/themes.ts`.
- **Denied:** `npm publish`, `npm audit fix`, changing npm config or tokens, force-push, non-interactive `eas submit`, edits inside `node_modules`, and reading `.env` files, keystores, signing certificates, provisioning profiles, `credentials.json`, `~/.npmrc` and `~/.ssh`.
- **Hooks** (Node scripts, so they work wherever Node runs):
  - `after-edit.mjs` (PostToolUse on Edit|Write): scans the edited file for the hard bans (network APIs, data-sending SDKs, `console.*`, engine purity, `setInterval` in play code) and runs ESLint on it once ESLint is installed; problems go straight back to Claude.
  - `before-stop.mjs` (Stop): if TypeScript files changed, runs `npm run typecheck` before Claude finishes; on errors Claude keeps working, at most once in a row. Set `CLAUDE_SKIP_STOP_TYPECHECK=1` to turn it off for a session.
  - `guard-contracts.mjs` (PreToolUse in the three dev agents only): blocks their edits to contract files and `themes.ts`.

## What was verified about Claude Code (2026-12-06)

Checked against the official docs (docs.anthropic.com redirects to code.claude.com) via the [docs map](https://code.claude.com/docs/en/claude_code_docs_map.md). Only verified syntax is used in the kit.

| Feature | What the docs say, and how the kit uses it | Source |
| --- | --- | --- |
| CLAUDE.md memory | Project memory at `./CLAUDE.md` or `./.claude/CLAUDE.md`, loaded every session; target under 200 lines; `@path` imports (relative to the importing file, up to four hops, ignored inside code spans and fenced blocks; outside paths need approval); imports do not reduce context cost. `.claude/rules/*.md` with a `paths` list load only when matching files are touched. The kit imports only `docs/CONTRACTS.md`; PLAN.md (216 KB) is referenced by section, not imported, and path rules carry area-specific guidance. | [Memory](https://code.claude.com/docs/en/memory) |
| Slash commands vs skills | Custom commands have been merged into skills; `.claude/commands/*.md` still works, but skills (`.claude/skills/<name>/SKILL.md`) are preferred and win on a name clash. Frontmatter used: `name`, `description`, `argument-hint`, `disable-model-invocation: true` (only you can run the step; its description is not loaded into context). `$ARGUMENTS` expands to the text after the command (`$ARGUMENTS[N]`/`$N` also exist). | [Skills](https://code.claude.com/docs/en/skills) |
| Subagents | `.claude/agents/*.md` with YAML frontmatter; `name` and `description` required; `tools` (comma-separated, inherits all if omitted), `disallowedTools`, `model` (`opus`, `sonnet`, `haiku`, a full model ID, or `inherit`), `isolation: worktree`, agent-scoped `hooks`, `color`. Invoke by asking, by `@agent-<name>`, or `claude --agent <name>`. Subagents load CLAUDE.md but not skills unless listed in `skills`, and a skill with `disable-model-invocation` cannot be preloaded, so launch commands pass the skill text as the task. | [Subagents](https://code.claude.com/docs/en/sub-agents) |
| Settings and permissions | `.claude/settings.json` (shared) and `.claude/settings.local.json` (personal, higher precedence); `allow`/`ask`/`deny` evaluated deny → ask → allow; `Bash(npm run *)` wildcard form (space before `*` matters); `Read(...)`/`Edit(...)` gitignore-style paths, `/path` anchored at the project, `**/dir/**` at any depth; project allow rules apply after workspace trust; `$schema` from schemastore. | [Settings](https://code.claude.com/docs/en/settings), [Permissions](https://code.claude.com/docs/en/permissions) |
| Hooks | `PostToolUse` with matcher `Edit|Write`, JSON on stdin (`tool_input.file_path`, `cwd`), exit 2 shows stderr to Claude; `Stop` exit 2 makes Claude continue, `stop_hook_active` prevents loops; per-hook `timeout` in seconds; `$CLAUDE_PROJECT_DIR` for script paths (it stays at the main checkout in worktrees; `cwd` follows the worktree). | [Hooks guide](https://code.claude.com/docs/en/hooks-guide), [Hooks reference](https://code.claude.com/docs/en/hooks) |
| Headless | `claude -p "<prompt>"` with `--allowedTools`, `--permission-mode`, `--output-format text|json|stream-json`, `--continue`/`--resume`; user-invoked skills run in `-p` when the prompt starts with `/skill-name`; `--bare` skips CLAUDE.md, skills and hooks (so do not use it with this kit); without `--bare`, `-p` runs the project's hooks. | [Headless](https://code.claude.com/docs/en/headless) |
| Worktrees | `claude --worktree <name>` (`-w`) creates `.claude/worktrees/<name>/` on branch `worktree-<name>`; needs a git repository with a commit and, interactively, a trusted folder; `-p --worktree` skips the trust check; `worktree.baseRef` `"fresh"` (remote default branch) or `"head"`; cleanup prompts on exit; `.worktreeinclude` copies gitignored files; subagents use `isolation: worktree`; manual `git worktree add` also works. | [Worktrees](https://code.claude.com/docs/en/worktrees) |

**Not verified, or used with care:**

- Skill names starting with digits (`00-…`, `03a-…`): the docs list only the characters a name cannot hold (control or zero-width characters, odd blanks, `<`, `>`), and digits and hyphens are not among them. If a command does not appear in the `/` menu, run `claude plugin validate .claude/skills` (Claude Code v2.1.233 or later) and update Claude Code.
- `worktree.baseRef` in a project (committed) settings file: documented as a setting without a stated scope. If it is ignored, worktrees branch from the remote default branch, so push `main` before launching streams.
- Agent-scoped hooks using `$CLAUDE_PROJECT_DIR`: documented for settings hooks; the subagent example uses a relative path. If the variable were empty, the guard would fail open, and `npm run check:contracts` in CI still blocks unlogged contract changes.
- How a background subagent handles a permission prompt it cannot show: not verified. The kit pre-approves what streams need; anything else is meant to stop the stream and be reported.
- Not used: agent teams, `!` shell injection in skills, asynchronous hooks, plugins.

## Where the plan came from

`docs/PLAN.md` is the current text of the live Claude Doc "Math Facts Game — Product & Technical Plan" (revision 335), read on 2026-12-06 with the docs tools: the full paged read of the document and its Markdown export agree paragraph for paragraph, and the export matches the supplied Markdown copy byte for byte. Date and author chips appear as plain text. `docs/PLAN-INDEX.md` lists its section line numbers; if the plan is ever replaced, regenerate the index with `grep -n '^#' docs/PLAN.md`.

## Troubleshooting

- `/next` says a step is blocked: read its Notes in `docs/PROGRESS.md`; fix the blocker or record a decision there.
- A command is missing from the `/` menu: check the folder name under `.claude/skills/`, then run `claude plugin validate .claude/skills`.
- Hooks: type `/hooks` to see them; `/status` shows which settings files loaded.
- A stream needs a contract change: it stops and reports; run the `integration-owner` agent ("Use the integration-owner agent to handle this change request: …"), merge its PR, then rebase the streams.
