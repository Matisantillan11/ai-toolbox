---
name: plan-expert
description: Turns an issue, idea or existing spec into a short design with acceptance criteria and subtasks, saved in docs/plans.
argument-hint: [--issue <number>] [--description "<text>"]
allowed-tools: Read Grep Glob Bash Write AskUserQuestion
---

# plan-expert

The plan lets the user agree on the approach before code, and gives `verify-task` a concrete "done". Size it to the work.

**Input:** a description, an issue (`gh issue view <n> --comments`), a spec under `docs/specs/`, or nothing → ask what to plan.

**Ground it** in the project instructions and the code it touches (patterns, helpers, tests). Mark real ambiguity `⚠️ Clarify: <question>` and ask.

**Sections**, `N/A` when one doesn't apply: Overview · Architecture · Data model / Interface contracts · Security & validation · Acceptance criteria (`- [ ]` items, each checkable by reading code or running a command) · Out of scope · Testing strategy. Start with `Source: <issue URL, spec path or request>`. Work beyond one sitting adds `## Subtasks`: ordered `- [ ]` items with where, what, criteria and dependencies.

**Write it.** Show the plan and wait for the go-ahead. Get the path from `node <this skill's directory>/scripts/plan.mjs path <slug>` (`--dir` if the project keeps plans elsewhere); it reuses an existing plan for the same work. Then run `plan.mjs check <file>` and fix every gap it lists. Report the path; from an issue, offer to comment it there.
