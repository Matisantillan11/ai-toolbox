---
name: apply
description: Implements an approved change from docs/changes/<name>/ task by task, checks each task off, then cleans the diff with unslop.
argument-hint: <change-name>
allowed-tools: Read Grep Glob Edit Write Bash
---

# apply

Turns an approved proposal into code, one task at a time, and nothing beyond it.

**Find the change.** Run `node <this skill's directory>/../propose/scripts/change.mjs tasks <name>`. It lists the open tasks as `sourcePath:line`, across every task file. Exit 2 means `docs/changes/<name>/` doesn't exist: stop there, name the open changes it lists, and point to `propose`. Never implement without the folder.

**Read before coding:** `proposal.md` (scope and criteria), the delta specs under `specs/` (the requirements and scenarios), `design.md` (the approach) and the project instructions.

**Each task, in order:**
1. Make the smallest change the task calls for in the project files, following the surrounding code. A bug-shaped task starts with a failing test. A UI task follows `frontend-craft`: `DESIGN.md` tokens, existing components, every state.
2. Run the focused tests for what changed.
3. Check the task off: `- [ ]` → `- [x]` at the reported `sourcePath:line`.

When a task can't be done as written (the design is wrong, or a requirement conflicts with the code), stop and say which task and why: that goes back to `propose`, not around it. Stay inside the change's scope.

**Finish.** When `change.mjs tasks` shows every task done, run `unslop` on the diff. It always runs here, last, right before `verify-task`.
