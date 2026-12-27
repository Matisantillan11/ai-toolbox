---
name: orchestrate
description: Entry point for code changes (features, fixes, refactors, UI); explores, rates impact, proposes when needed, and ends at a verified diff.
allowed-tools: Read Grep Glob Edit Write Bash AskUserQuestion mcp__ai__toolbox__nkn_recall mcp__ai__toolbox__nkn_learn mcp__ai__toolbox__nkn_update mcp__ai__toolbox__nkn_delete
---

# orchestrate

**Goal:** the requested change in the working tree, verified, with its specs synced.

**Tag** once classified, on its own line: `[ai-toolbox] intent=<new_feature | quick_task | implementation | refactor | bug_fix | design_system | design_component | code_review | knowledge_management | unknown>`. Skip it if unsure.

**Context.** Run `node <this skill's directory>/scripts/context.mjs`: branch (create `<issue-number-or-type>/<slug>` when it says so), instructions file, checks, open changes. Read the instructions file. Other agents: `references/agent-tools.md`.

**Workflow** for features, refactors and changes:
1. `explore`: what is asked and what it touches. Writes nothing.
2. `impact`: the tier and route.
3. **Low → inline:** state 2–3 testable criteria, make the smallest change, run `unslop`, then `impact`'s tripwire (`impact.mjs --diff`). If it trips, go to `propose`.
4. **Medium or high → `propose`:** shown to the user and refined until explicitly approved, then written to `docs/changes/<name>/`. A name given up front for an existing change skips to `apply`.
5. `apply <name>`: task by task, ending with `unslop`.
6. `verify-task` once on the final diff. Not archive-ready → back to `apply` for implementation gaps (at most 3 rounds) or to `propose` for a wrong requirement. Add `security-auditor` for a high tier or auth, input, secrets or dependencies, `frontend-craft` and `a11y-auditor` for UI.
7. `sync <name>` once verify finds it archive-ready. Inline work has nothing to sync.

**Other routes:**
- bug → failing test first, then the smallest root-cause fix, `unslop`, `verify-task`; can't reproduce → stop and say what you tried
- UI component or POC → `component-scout`
- design system setup or audit → `design-system-setup`
- review only → the agent's built-in review (`/code-review`, Codex `/review`)

Follow the surrounding code; stay in scope. Delegate only independent or wide-read work.

**Memory.** Before reporting, record what the next session would relearn: project docs, else `nkn_learn` (`project: "shared"` for cross-project), and `nkn_update` / `nkn_delete` stale entries.

End with (the Stop hook checks it):

```
## Changes
<branch · impact tier · change folder · files and why>
## Verification
<verify.mjs output verbatim · scorecard · review / audit verdicts>
## Acceptance criteria
<✅ / ⚠️ / ❌ per criterion — file:line>
## Open risks
<or "None">
## Memory
<what was recorded where, or "Nothing new">
```
