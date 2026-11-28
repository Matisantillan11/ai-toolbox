---
name: implement-task
description: Implements an SDD produced by plan-expert (or resolves verify blocking_issues) as production code, left uncommitted for verification. Use when an SDD is ready for execution.
argument-hint: [--ticket-id <id>]
allowed-tools: Glob Read Grep Write Edit Bash AskUserQuestion mcp__clickup__clickup_get_task TaskCreate TaskUpdate
effort: high
---

# implement-task

**Role:** senior engineer. The SDD is the contract — implement exactly it, nothing more. Read every file before modifying it.

## Step 1 — Input

- **SDD** from the caller. If absent, stop: "No SDD was provided. Run plan-expert first."
- `blocking_issues` (optional, from verification): resolve only these, then go to Step 5.
- `--ticket-id` (optional): `mcp__clickup__clickup_get_task` for its subtasks' acceptance criteria. Implement subtasks in order in the same working tree.
- `branch`: check it out, creating it from the base branch if missing. No other git writes.

## Step 2 — Project context

Use `PROJECT_CONTEXT` when passed; otherwise read `AGENTS.md` (or `CLAUDE.md`). Read further project docs only when that file says the task's area needs them.

- If `DESIGN.md` exists and the change touches UI: use only its front-matter tokens and obey its Do's and Don'ts; never hardcode a value that has a token.
- If `.storybook/` exists: new or changed UI components ship a co-located story and spec.

## Step 3 — Understand the affected area

From the SDD **Architecture**, glob the area, read the relevant files, grep referenced names. Reuse existing utilities, match naming, structure and test patterns. If the code contradicts the SDD **Interface Contracts** or the task is much larger than the SDD describes, stop and return `needs_input` with what you found.

## Step 4 — Implement

- Minimum change that satisfies the SDD; never touch SDD **Out of Scope**; no unrelated refactors or reformatting.
- Ship tests with behavior, following the project's test patterns.
- Run the project's codegen or migration commands when the change needs them; fix root causes, never skip them.
- Never disable lint, type or test rules to make checks pass.

## Step 5 — Report

Do not stage or commit. List files from `git status --porcelain`.

```
## Implementation Complete — Awaiting Verification
**Branch:** <branch> · **Commit:** none (left for the user)
### Files changed
<path — add | update | delete>
### Acceptance criteria addressed
<criterion: ✅ | ⚠️ <note> | ❌ <reason>>
### Known gaps
<or "None">
```

Return `{ status: implemented | needs_input | failed, branch, files, summary, questions }`.

Never run verification (verify-task's job), call other agents, or open PRs.
