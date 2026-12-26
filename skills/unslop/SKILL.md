---
name: unslop
description: Cleans AI noise and over-engineering from a change: needless comments, redundant tests, stale docs, dead code. Keeps behavior.
argument-hint: [--base-branch <branch>]
allowed-tools: Read Grep Glob Edit Bash
---

# unslop

A cleanup pass over the lines a change added. It removes what generated code tends to leave behind and never changes behavior. It is not a gate: it reports, and the commit or PR goes ahead either way.

**Scope.** Run `node <this skill's directory>/scripts/unslop.mjs [--base-branch <branch>]`. It picks the closest base branch, lists the files in scope and flags debug output, narrating comments, commented-out code and doc paths that don't exist. Read the diff of those files (`git diff <merge-base>`); edit only lines the change added. Run it after a review (`/code-review`, Codex `/review`) when there is one, since fixing findings adds noise too. Skip it if it already ran and nothing changed since.

**Comments.** Keep one when removing it could lead someone to break the code: a hidden constraint, a required order, an external quirk, a unit the names don't show. Remove ones that repeat the code, defend a choice ("for simplicity"), or narrate the edit ("now handles nulls", "as requested"). A justification that hides a constraint keeps only the constraint: `// The API rejects concurrent writes to the same account.` Keep license headers, linter directives, ticketed TODOs and required doc comments. An unclear one stays and goes in the report.

**Tests** (only ones the change added). Fewest tests that catch the same regressions: drop a test when another fails for the same reason, or when it only checks a mock or the framework; merge same-behavior cases into the project's parameterized form; assert observable results, not internals. Name the test that covers each removed one; if none does, keep it. Tests for an acceptance criterion or a bug stay.

**Docs** (only ones the change touched). Check every command, path, name and default against the code and fix what doesn't match. Lead with what the reader can do; no introductions, sales adjectives or change history.

**Code.** Remove dead leftovers: unused imports and variables, debug output, commented-out code. Over-engineering (a single-use wrapper, an option nothing passes, a guard that can't trigger): simplify it when the checks cover it, else list it as a suggestion.

**Check.** Run the project's checks (`verify-task`'s `scripts/verify.mjs`). Undo any edit that makes one fail. Leave edits uncommitted.

**Report** in a few lines: what was removed or merged, the test covering each removed one, and suggestions left for the author.

Never change public signatures or error handling, edit lines the change didn't touch, or remove a test to make a suite pass.
