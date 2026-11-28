---
name: verify-task
description: Verifies an implementation against its SDD. Runs the project's checks through a deterministic script (verdict from exit codes), then code-review and the SDD acceptance criteria. Returns a pass/fail report. Invoked by verify-task-agent.
argument-hint: [--diff-scope working_tree|branch] [--base-branch <base>] [--ticket-id <id>]
allowed-tools: Glob Read Grep Bash mcp__clickup__clickup_get_task
effort: medium
---

# verify-task

**Role:** final gate. Find gaps, never fill them: read-only, report every failing check and unmet criterion so the implementer can fix them.

## Step 1 — Inputs

- **SDD** from the caller. If missing or without a non-empty **System-Level Acceptance Criteria** section, stop: "SDD is missing or has no System-Level Acceptance Criteria. Cannot verify."
- `--diff-scope`: `working_tree` (default — runs end uncommitted) or `branch` (vs `--base-branch`, else `main` → `master` → `develop`).
- `--ticket-id` (optional): fetch it with `mcp__clickup__clickup_get_task` and add each subtask's **Acceptance criteria** to step 4.

`CHANGED_FILES`: working_tree → `git diff --name-only HEAD` ∪ `git ls-files --others --exclude-standard`; branch → `git diff --name-only <base>...HEAD`. Never stage files to inspect them.

## Step 2 — Automated checks (deterministic)

Run `node <this skill's directory>/scripts/verify.mjs` from the project root. It runs the project's checks (from `.ai-toolbox/project.json`, else package.json scripts: types, lint, format, test, build) and exits 0 pass · 1 fail · 2 unconfigured.

Paste its output verbatim as the Automated Checks section. Never rerun a check another way, reinterpret a result, or mark a check passed that the script failed. Exit 2 → FAIL with blocking issue "No verification commands configured for this project."

## Step 3 — Code review

Run the `code-review` skill on `CHANGED_FILES` (never apply fixes). Classify each finding ❌ Error (blocks) or ⚠️ Warning (deferred).

## Step 4 — Acceptance criteria

For each SDD System-Level Acceptance Criterion and each ticket subtask criterion: ✅ Met (cite file:line — required) · ⚠️ Partial · ❌ Not Met.

## Step 5 — Report and return

**Verdict:** PASS iff the script exited 0, no ❌ code-review Error, and no ❌ Not Met criterion.

```
## Verification Report
**Diff scope:** <working tree | branch vs base> | **Verdict:** ✅ PASS | ❌ FAIL
### Automated Checks
<verify.mjs output, verbatim>
### Code Review
<"No issues found." or ❌/⚠️ items with file:line>
### Acceptance Criteria
- ✅/⚠️/❌ <criterion> — <evidence or gap>
### Blocking Issues
<numbered ❌ items, or "None.">
```

Return `verification_status: pass | fail`, `blocking_issues` (numbered list, on fail), `report`.

Never create, edit, delete, stage or commit files.
