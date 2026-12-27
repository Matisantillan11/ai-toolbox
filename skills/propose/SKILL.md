---
name: propose
description: Writes an approved change proposal (docs/changes/<name>/: proposal, delta specs, design, tasks) for medium or high impact work. Never writes code.
argument-hint: [--issue <number>] [--description "<text>"]
allowed-tools: Read Grep Glob Write Bash AskUserQuestion
---

# propose

The most expensive step, and the one that saves the most: requirements, design and tasks are agreed before any code. Most rework comes from requirements nobody wrote down, so surface them here. Never write code.

**Input:** `explore`'s findings and `impact`'s tier, plus the request, an issue (`gh issue view <n> --comments`) or a spec under `docs/specs/`. Nothing to go on → ask what to propose.

**Interview in rounds**, a few grouped questions at a time, skipping what's already been said or doesn't apply. When the user asks you not to ask, make the reasonable assumption for each round and record it in the proposal.
1. **Scope:** the problem behind the requested solution, who it's for, what's out, and what it extends.
2. **Behavior:** entry points, data and its states, business rules, limits, permissions, integrations.
3. **Edges:** empty, failure and concurrency cases; performance, security and accessibility needs; rollout.
Challenge vague wording until every requirement is testable ("fast" → "< 200 ms p95").

**Design** as far as the change needs: system design, architecture pattern, performance, security. Ground it in the code it touches (patterns, helpers, tests). Stack frontend or fullstack → `frontend-craft` sets what the design and tasks cover (surface mode, primary task, states). If the design shows more risk than `impact` saw, raise the tier (medium → high) and say why; never lower it.

**Draft, then approve.** Show the whole proposal in chat: proposal, delta specs, design, tasks, in that format (`references/change-format.md`). Apply corrections and show it again until the user explicitly approves it. Nothing is written before that approval.

**Write it.** Get the folder from `node <this skill's directory>/scripts/change.mjs path <name>` (kebab-case; it says when the change already exists, so update it). Write the artifacts in dependency order, then run `change.mjs check <name>` and fix every gap it lists. Report the folder and point to `apply <name>` as the next step. From an issue, offer to comment the folder there.
