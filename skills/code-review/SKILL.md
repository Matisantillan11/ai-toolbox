---
name: code-review
description: Reviews a change against the project's own rules first, then correctness and structure. Read-only. Use on uncommitted changes or a branch diff before the user commits.
argument-hint: [--base-branch <branch>]
allowed-tools: Read Grep Glob Bash
---

# code-review

Find what would make a reviewer send the change back, before the user commits it. Report; don't edit — the author decides what to change. Lint, types and tests are `verify-task`'s job, so don't rerun them here.

**Scope:** the working tree (`git diff HEAD` plus untracked files read in full), or `git diff <base>...HEAD` with `--base-branch`.

**Project rules come first.** The repo's `AGENTS.md` / `CLAUDE.md` non-negotiables and definition of done, plus any docs it routes the touched area to. A team's own rules outrank general taste; breaking one is blocking.

**Then correctness:** does what was asked and no more; edge cases (empty, null, failure) handled; input validated at trust boundaries; no secrets or injection paths; every caller of a changed signature updated; new behavior has a test that would fail without it; no dead code or stray debug output. Structure — reuse over new abstractions, single-purpose units, no speculative options — is a warning unless the project says otherwise.

**Report** blocking errors and warnings separately, each as `file:line — issue — fix`, then a one-line verdict (approve / request changes).
