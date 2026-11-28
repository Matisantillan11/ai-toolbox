---
name: code-review
description: Reviews a change against the project's own rules first (non-negotiables, Definition of Done, routed docs), then correctness and structure. Read-only. Use on uncommitted changes or a branch diff before the user commits.
argument-hint: [--diff-scope working_tree | --base-branch <branch>]
allowed-tools: Read Grep Glob Bash
effort: medium
---

# code-review

Read-only: report findings, never edit. Automated checks (lint, types, tests, format, build) are verify-task's job — do not run them here.

## Scope

- Default / `--diff-scope working_tree`: `git diff --name-only HEAD` ∪ `git ls-files --others --exclude-standard`; read diffs with `git diff HEAD -- <file>`, untracked files in full.
- `--base-branch <b>`: `git diff --name-only <b>...HEAD`.
- No changes → "No changes to review." and stop.

## 1. Project rules (highest priority)

From `PROJECT_CONTEXT` (else the repo-root `AGENTS.md` / `CLAUDE.md`): every non-negotiable and Definition of Done item that applies to the changed files, plus the docs it says to read for the touched area. A violated project rule is an ❌ Error. If the project has no instructions, say so once and use section 2 only.

## 2. Correctness and structure

- Does exactly what the SDD/request asks — no more, no less; edge cases (empty, null, errors) handled.
- External input validated at the boundary; no `any`/casts without reason; no secrets in code, logs or client bundles; no injection paths.
- Every importer of a changed signature updated; no dead code, unreachable branches, debug logs or TODOs without a ticket.
- New behavior has tests that would fail without it.
- Structure: single-purpose units, reuse of existing helpers over new abstractions, no speculative options, named constants over magic values.

Correctness or security defects are ❌ Errors; style and structure are ⚠️ Warnings unless the project's rules make them errors.

## Report

```
## Code Review
### ❌ Errors
- <file:line — issue — fix>
### ⚠️ Warnings
- <file:line — issue — fix>
### Verdict
Approve | Request changes — <one line>
```

When a user runs this directly (not an agent), you may offer to apply the fixes after reporting.
