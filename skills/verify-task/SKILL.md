---
name: verify-task
description: Completion check for a finished change — runs the project's checks through a deterministic script, reviews the diff, and checks each acceptance criterion. Run once on the final diff, not after every step.
argument-hint: [--base-branch <base>]
allowed-tools: Glob Read Grep Bash
---

# verify-task

Answers one question: is this change done? It reports gaps for the implementer to fix rather than fixing them itself, so the verdict stays independent of the work it judges.

**Scope:** the uncommitted working tree (`git diff HEAD` plus untracked files), or the branch against `--base-branch` when the work is already committed.

**1. Automated checks.** Run `node <this skill's directory>/scripts/verify.mjs` from the project root. It runs the checks from `.ai-toolbox/project.json` (else the package.json types/lint/format/test/build scripts), derives the verdict from exit codes (0 pass · 1 fail · 2 unconfigured), and stamps which tree it verified — the Stop hook uses that stamp to confirm verification ran on the final diff, so re-run it after any later edit. Its output is the source of truth for the checks: quote it verbatim. Unconfigured counts as a failure, because "nothing checked" isn't "passed".

**2. Review.** Run `code-review` on the changed files. Correctness or security defects block; style notes don't.

**3. Acceptance criteria.** Each criterion from the plan in the repo (or the GitHub issue, or the ones stated inline) is ✅ met with file:line evidence, ⚠️ partial, or ❌ not met.

**Verdict:** pass only when the script passed, the review found no blocking defect, and no criterion is ❌. On fail, list the blocking issues as a numbered list specific enough to act on directly.
