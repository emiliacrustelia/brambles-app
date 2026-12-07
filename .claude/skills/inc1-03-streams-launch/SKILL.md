---
name: inc1-03-streams-launch
description: Increment 1, days 2-3. Checks that contracts are merged, then starts the four parallel streams (03a engine, 03b persistence, 03c keypad and Sunny Squares variants, 03d gate/profiles/setup) as subagents in their own git worktrees, or prints the commands to run them as four worktree sessions.
argument-hint: "[subagents | sessions] (default: ask)"
disable-model-invocation: true
---

# 03 · Launch the day 2–3 parallel streams (Increment 1)

## Goal

Run four independent streams at the same time, each in its own git worktree so edits never collide, all building against the day-1 contracts.

| Stream | Command | Agent | Owns (writes) |
| --- | --- | --- | --- |
| 03a | `/inc1-03a-engine` | engine-dev | `src/engine/**` except contracts |
| 03b | `/inc1-03b-persistence` | persistence-dev | `src/db/**` except contracts, `test/sql/**` |
| 03c | `/inc1-03c-ui-keypad-theme` | ui-dev | `src/theme/**` (not themes.ts or types.ts), `src/ui/**`, `app/play/**` (a static preview only) |
| 03d | `/inc1-03d-gate-profiles-setup` | ui-dev | `app/**` (not `app/play/**`), `src/features/{gate,profiles,setup,onboarding}/**`, `src/state/appStore.ts` |

Shared files (`package.json` scripts, Jest config, `src/i18n/en.ts`) may conflict a little; the merge step (`/inc1-03z-streams-merge`) resolves that.

## Read first

- `docs/PROGRESS.md` (step 02 must be `done`), `docs/CONTRACTS.md`, README "Running parallel streams".

## Preconditions (check, and stop with a clear message if any fails)

1. `git branch --show-current` is `main`, `git status --short` is empty, and `main` contains the merged contracts (`git log --oneline -5`).
2. `npm run ci` passes on `main`.
3. `.gitignore` contains `.claude/worktrees/`.
4. No stream is already `in progress` in PROGRESS.md (otherwise ask whether to resume instead).

## Option A — subagents from this session (argument `subagents`)

1. For each stream, read its skill file (`.claude/skills/inc1-03a-engine/SKILL.md`, `inc1-03b-persistence`, `inc1-03c-ui-keypad-theme`, `inc1-03d-gate-profiles-setup`) and pass the full text below the frontmatter as the task, adding: "You are running as stream <id> in your own worktree. Run `npm ci` first, then `git switch -c stream/<id>`. Commit on that branch; do not push or merge. Finish with the report the skill asks for, including your branch name and head SHA."
2. Start all four in the same turn so they run in parallel, in the background: engine-dev for 03a, persistence-dev for 03b, ui-dev for 03c, and a second ui-dev for 03d. These agents have `isolation: worktree`, so each gets its own checkout (branched from the current `HEAD` because `.claude/settings.json` sets `worktree.baseRef` to `"head"`).
3. Mark 03a–03d `in progress` in PROGRESS.md with the start time.
4. As each finishes, record its branch, SHA and report summary in PROGRESS.md, and relay any contract change request to the integration-owner (do not let streams edit contracts). If a stream stalls on a permission prompt it cannot answer, tell the human what it needs.
5. When all four are done, tell the user to run `/inc1-03z-streams-merge`.

Permission note: file edits under `src/`, `app/`, `test/`, `scripts/` and `docs/` are pre-approved in `.claude/settings.json`; `npm ci`, tests, lint, typecheck and `git commit` are pre-approved. Installing packages, editing `package.json` or config files, and pushing all still ask, by design.

## Option B — four interactive sessions (argument `sessions`)

Print these instructions for the human (one terminal each, from the repository root):

```bash
claude --worktree inc1-03a-engine        # then type: /inc1-03a-engine
claude --worktree inc1-03b-persistence   # then type: /inc1-03b-persistence
claude --worktree 03c-ui            # then type: /inc1-03c-ui-keypad-theme
claude --worktree 03d-gate          # then type: /inc1-03d-gate-profiles-setup
```

Each session runs in `.claude/worktrees/<name>/` on branch `worktree-<name>`. In each, run `npm ci` first (the skill says so). Exit each session with "keep" when asked, so the branch survives for the merge.

Headless variant (no prompts can be answered, so anything not pre-approved is denied; good for streams that should not touch configs):

```bash
claude -p --worktree inc1-03a-engine --permission-mode acceptEdits "/inc1-03a-engine"
```

## If days 2–3 get tight

Agreed slip rule: Sunny Squares' doodles (`<Decorations>`) and wobbly grid (`<ScreenBackground>`) may slip to week 2; 03c then ships `plain` background and no decorations behind the same components. Record any slip in PROGRESS.md "Scope slips".

## Acceptance criteria for this step

- Four streams running (or the human has the four commands), each on its own branch and worktree, each marked `in progress` in PROGRESS.md.

## Do not

- Start streams before the contracts are merged to `main`.
- Let two streams own the same folder, or let any stream edit contract files.
- Merge anything here (that is `/inc1-03z-streams-merge`).

## Report back

Which option ran, the four branches and worktree paths, start times, and what the human should watch for. Then: "When all four report done: `/inc1-03z-streams-merge`."

Argument: $ARGUMENTS
