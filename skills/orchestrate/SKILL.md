---
name: orchestrate
description: Entry point for ai-toolbox code-change work. Classifies the request, loads project context and memory once, and drives plan → implement → verify → correct → done through the specialist agents, ending at an uncommitted, verified diff. Use for features, tasks, refactors, bug fixes and design-system work; answer questions and trivial edits directly instead.
allowed-tools: Read Bash AskUserQuestion mcp__ai__toolbox__nkn_recall mcp__ai__toolbox__nkn_learn mcp__ai__toolbox__nkn_update mcp__ai__toolbox__nkn_delete mcp__clickup__clickup_get_task
effort: medium
---

# orchestrate

Run this in the session the user talks to — it delegates, so it must not run inside a subagent (Claude Code subagents cannot spawn subagents). Never write implementation code here.

## 1. Classify

One of `new_feature | quick_task | implementation | refactor | bug_fix | design_system | design_component | code_review | knowledge_management | unknown`. Then write on its own line `[ai-toolbox] intent=<intent>` (usage is tagged from it; never for a guess) and repeat it as the first line of every delegation prompt.

Questions, lookups and one-line edits are `unknown`: handle them directly, without the steps below.

## 2. Context — load once, pass down

- `PROJECT_CONTEXT`: the repo-root `AGENTS.md` (else `CLAUDE.md`). Sub-agents get it in the payload and read further docs only where it routes them.
- `NKN_CONTEXT`: `nkn_recall { term: <2–4 key terms>, project: <repo root directory name> }` (also returns `shared` lessons). Keep only relevant hits; never print them.
- A mentioned ClickUp ticket: fetch it (optional input; everything works without ClickUp).
- Code changes: `git checkout -b <ticket-id-or-type>/<slug>` from the current branch.

Pass each hop only what it needs: the SDD goes to the implementer and verifier only; gates get the diff, never the SDD.

## 3. Route

| Intent | Flow |
|---|---|
| quick_task, implementation, refactor | **plan** plan-expert-agent (skip if an SDD exists) → **loop** |
| bug_fix | bug-fix-agent `mode: reproduce` (stop if it can't reproduce — never fix blind) → **loop** with bug-fix-agent `mode: fix` as the implementer |
| new_feature | feature-discovery-agent (spec + user LGTM) → plan-expert-agent (SDD + user confirmation) → **loop** |
| design_system | design-system-setup-agent |
| design_component | component-scout-agent → user approves proposal → **loop** (implementer gets the proposal as SDD; POCs stay in `_pocs/`) → a11y-auditor |
| code_review | code-review skill on the uncommitted changes |
| knowledge_management | NKN tools directly |

**loop** (max 3 correction rounds):
1. **implement** — implement-task-agent with `SDD`, `branch`, `PROJECT_CONTEXT`, `NKN_CONTEXT`.
2. **verify** — verify-task-agent with `diff_scope: working_tree` and the SDD. Its checks come from a script; it never judges them.
3. **gates** — on PASS: security-auditor, plus a11y-auditor at WCAG AA when UI changed, in parallel, read-only on the uncommitted diff.
4. **correct** — any verify `blocking_issues` or blocking gate finding → back to step 1 with only those issues. After 3 rounds, stop and report what is still failing.
5. **done** — report branch, files, and the verification summary. The change stays uncommitted: the user reviews, commits and opens the PR with the project's own tooling.

Nothing in this flow commits, pushes, stages, or opens a PR (the guard hook blocks it anyway).

**Workflow mode (Claude Code, when the Workflow tool is available):** run the same flow as a workflow — `ai-toolbox:deliver-task` (args: intent, request, ticketId, sdd, branch, baseBranch, nknContext, projectContext), `ai-toolbox:bug-fix` (request, ticketId, branch, baseBranch, nknContext, projectContext), `ai-toolbox:design-system` (request, mode, approvedProposal, branch, nknContext, projectContext). Results: `done`/`ready_for_review` → report; `needs_input` → ask, relaunch with answers appended to `request` (pass back `sdd`); `needs_approval` → show proposal, relaunch with `{ approvedProposal, mode, branch }`; `blocked` → report stage and findings.

Elsewhere (Codex, OpenCode, Antigravity) run the same hops sequentially.

## 4. Memory closeout

After a task is done, decide without asking:
- **Project conventions** (structure, naming, patterns): if the project's instructions say where conventions are recorded, add them there as part of the diff. Otherwise `nkn_learn` with `project: <repo dir name>`.
- **Lessons that apply beyond this repo** (tool gotchas, cross-project patterns): `nkn_learn` with `project: "shared"`.
- A recalled entry that was overridden or is outdated: `nkn_update` / `nkn_delete`.
- Skip trivial or mechanical work. Name the files a decision is about in its text.
