---
name: verify-task
description: Report-only completion check: runs project checks by script, reviews the diff, scores it against the change's artifacts, and decides archive-readiness.
argument-hint: [--base-branch <base>] [--change <name>]
allowed-tools: Glob Read Grep Bash
---

# verify-task

Answers one question: does the implementation match what was agreed? It creates and fixes nothing. It reports gaps for the implementer, so the verdict stays independent of the work it judges.

**Scope:** the uncommitted working tree (`git diff HEAD` plus untracked files), or the branch against `--base-branch` when the work is already committed.

**1. Automated checks.** Run `node <this skill's directory>/scripts/verify.mjs` from the project root. It runs the checks from `.ai-toolbox/project.json` (else the package.json types/lint/format/test/build scripts), derives the verdict from exit codes (0 pass · 1 fail · 2 unconfigured), and stamps which tree it verified. The Stop hook uses that stamp to confirm verification ran on the final diff, so re-run it after any later edit. Quote its output verbatim. Unconfigured counts as a failure: "nothing checked" isn't "passed".

**2. Review.** Review the changed files with the agent's built-in review (`/code-review` in Claude Code, `/review` in Codex), else read the diff yourself.

**3. The change's artifacts.** `node <this skill's directory>/scripts/criteria.mjs` finds the branch's change in `docs/changes/` and lists its acceptance criteria, task progress and the changed files (`--change <name>` to pick one). Read its delta specs and `design.md`. No change (inline work) → the criteria stated inline or in the GitHub issue. Each criterion is ✅ met with file:line evidence, ⚠️ partial, or ❌ not met.

**3b. UI changes.** When the diff touches UI files, run `frontend-craft`'s `scripts/ui-scan.mjs` on them and review them through its lenses (with `a11y-auditor` for accessibility). Its p0/p1 findings are Critical, p2 Warning, p3 Suggestion, and its per-lens scores go in the report.

**Scorecard**, each dimension pass / partial / fail:
- **Completeness:** every task checked off, every criterion met, every ADDED or MODIFIED scenario implemented.
- **Correctness:** the checks pass, and the review found no defect in logic, security or error handling.
- **Coherence:** the code follows `design.md` and the project's patterns; nothing out of scope slipped in.

**Issues**, each with a recommendation specific enough to act on directly:
- **Critical:** blocks archiving: a failed check, a ❌ criterion, an open task, a correctness or security defect.
- **Warning:** should be fixed: a ⚠️ criterion, drift from the design, a missing test for a scenario.
- **Suggestion:** optional polish.

**Archive-readiness:** ready only when the script passed and there are no Critical issues. Otherwise say where the work goes back to: implementation gaps → `apply`; a wrong or missing requirement → `propose`.
