---
name: orchestrate
description: Entry point for code changes (features, fixes, refactors, UI); ends at a verified, uncommitted diff.
allowed-tools: Read Grep Glob Edit Write Bash AskUserQuestion mcp__ai__toolbox__nkn_recall mcp__ai__toolbox__nkn_learn mcp__ai__toolbox__nkn_update mcp__ai__toolbox__nkn_delete
---

# orchestrate

**Goal:** the requested change in the working tree, verified, uncommitted. The user commits; the guard hook blocks git writes anyway.

**Tag** once classified, on its own line: `[ai-toolbox] intent=<new_feature | quick_task | implementation | refactor | bug_fix | design_system | design_component | code_review | knowledge_management | unknown>`. Skip it if unsure.

**Context.** Run `node <this skill's directory>/scripts/context.mjs`: branch (create `<issue-number-or-type>/<slug>` when it says so), instructions file, checks, existing plans. Read the instructions file and any plan, spec or issue (`gh issue view <n> --comments`) it points to. `nkn_recall` (`project`: the repo name) when conventions or history matter. Other agents: `references/agent-tools.md`.

**Route** by need:
- a spec is requested, or requirements are unclear → `feature-discovery` (spec in `docs/specs/`)
- a design or plan is requested, or the change is non-trivial or multi-area → `plan-expert` (small changes: 2–3 criteria inline)
- bug → failing test first, then the smallest root-cause fix; can't reproduce → stop and say what you tried
- UI component or POC → `component-scout`
- design system setup or audit → `design-system-setup`
- review only → the agent's built-in review (`/code-review`, Codex `/review`)

Follow the surrounding code; stay in scope. Delegate only independent or wide-read work.

**Done.** Run `unslop` on the diff, then `verify-task` once on the final diff; fix and re-run, at most 3 rounds. Add `security-auditor` for auth, input, secrets or dependencies, `a11y-auditor` for UI. Before reporting, record what the next session would relearn: project docs, else `nkn_learn` (`project: "shared"` for cross-project), and `nkn_update` / `nkn_delete` stale entries.

End with (the Stop hook checks it):

```
## Changes
<branch · files and why>
## Verification
<verify.mjs output verbatim · review / audit verdicts>
## Acceptance criteria
<✅ / ⚠️ / ❌ per criterion — file:line>
## Open risks
<or "None">
## Memory
<what was recorded where, or "Nothing new">
```
