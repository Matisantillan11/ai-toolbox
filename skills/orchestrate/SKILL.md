---
name: orchestrate
description: Entry point for ai-toolbox code-change work — features, tasks, refactors, bug fixes, UI components and design-system work. Takes a request to an uncommitted, verified diff the user reviews and commits. Questions, lookups and one-line edits don't need it.
allowed-tools: Read Grep Glob Edit Write Bash AskUserQuestion mcp__ai__toolbox__nkn_recall mcp__ai__toolbox__nkn_learn mcp__ai__toolbox__nkn_update mcp__ai__toolbox__nkn_delete
---

# orchestrate

**Goal:** the change the user asked for, implemented in the working tree, verified against the project's own checks, left uncommitted. The user reviews, commits and opens the PR with their own tooling — that is why nothing here commits, pushes or stages (the guard hook blocks it regardless).

## Tag the work

Once you know what kind of request it is, write on its own line `[ai-toolbox] intent=<intent>` — one of `new_feature | quick_task | implementation | refactor | bug_fix | design_system | design_component | code_review | knowledge_management | unknown`. Token usage is grouped by it, and the report guard (below) uses it to know a code change is underway; skip it when you're unsure rather than guess.

## Context

The project's `AGENTS.md` (or `CLAUDE.md`) says how the repo works; read it once. `nkn_recall` (`project: <repo dir name>`, a few key terms) returns past decisions and cross-project lessons — worth it when the task touches conventions, architecture or an area with history. A mentioned GitHub issue (`gh issue view <n> --comments`) and any spec or plan for it under `docs/` are the requirements; read them before planning. Outside Claude Code, `references/agent-tools.md` maps the tool names these skills use to Codex and OpenCode.

Working on a branch keeps the user's base branch clean: if on the default branch, create `<issue-number-or-type>/<slug>` first.

## Getting to the diff

Judge how much process the request needs; these skills are there when they help:

- **Unclear requirements** → `feature-discovery`. Building the wrong thing is the most expensive failure.
- **Non-trivial or multi-area change** → `plan-expert` for a short design and acceptance criteria the user confirms. The acceptance criteria are what verification checks later, so a change without them has nothing concrete to be verified against. Small changes can state 2–3 criteria inline instead.
- **Bug** → reproduce it with a failing test before changing production code, then make the smallest fix on the root-cause path. A fix you never saw fail can't be shown to work. If it won't reproduce, stop and say what you tried.
- **UI component or POC** → `component-scout` first, so you reuse before you build; the user approves its proposal.
- **Design system setup or audit** → `design-system-setup`.
- **Review only** → `code-review`.

Match the surrounding code's patterns, naming and test style; reuse existing helpers. Stay inside the agreed scope and surface anything that would grow it.

**Sub-agents** are yours to use when they pay off: independent pieces that can run in parallel, or a wide search/read whose detail you don't need in your own context. Give each one the goal, what it may touch, and what to return. Don't delegate what you'd redo anyway — a hand-off that duplicates your own lookups only adds cost.

## Done means verified

Run `verify-task` once on the finished change — it runs the project's checks through a script and checks the acceptance criteria. On failure, fix the specific failures and verify again; after 3 rounds stop and report what still fails rather than loop. Add `security-auditor` when the change touches auth, input handling, secrets or dependencies, and `a11y-auditor` when it changes UI.

End with this report — the Stop hook checks these sections exist and that verification ran on the final diff (it also applies to untagged turns that edit code):

```
## Changes
<branch · files changed and why, one line each>
## Verification
<verify.mjs output verbatim · code-review / audit verdicts>
## Acceptance criteria
<✅ / ⚠️ / ❌ each criterion — file:line evidence>
## Open risks
<what wasn't checked, follow-ups, or "None">
## Memory
<what you recorded and where (project docs / nkn_learn / nkn_update), or "Nothing new">
```

## Memory

Before the report, keep what the next session would otherwise relearn, without asking — the report's `## Memory` section says what you kept: project conventions go where the project records them (else `nkn_learn` with the repo name); lessons that apply beyond this repo go to `nkn_learn` with `project: "shared"`; outdated recalled entries get `nkn_update` / `nkn_delete`. Skip it for mechanical work.
