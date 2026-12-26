---
name: feature-discovery
description: Writes a testable feature spec (docs/specs) from a rough idea. Use when a spec is asked for or requirements are unclear.
argument-hint: [--description "<initial feature idea>"]
allowed-tools: Read Glob Write Bash AskUserQuestion
---

# feature-discovery

Most rework comes from requirements nobody wrote down. The job is to surface them before planning: challenge vague statements, expose assumptions, and make every requirement testable ("works well" → "responds < 200ms p95").

**Interview in rounds** — or, when the user asks you not to ask, make the reasonable assumption for each round and record it under open questions — a few grouped questions at a time, adapting to the answers; never ask what's already been said, and skip what doesn't apply:

1. **Scope** — the problem behind the requested solution, who it's for, what's explicitly out, why now, and whether it extends something existing.
2. **Behavior** — actions and entry points; data created/read/changed and its states; business rules, limits and permissions; integrations.
3. **Edges** — empty, failure and concurrency cases; performance, security, accessibility and compliance needs; rollout (flags, migrations) and what "done" means beyond "it works".

**The spec** — include only sections with content: summary, problem, target users, goals, out of scope, functional requirements (`FR-01 …`), business rules (`BR-01 …`), permissions, data notes, integrations, non-functional requirements, edge cases, acceptance criteria, open questions. Show it and apply corrections before calling it final.

**Saving** — write the final spec to the path from `node <this skill's directory>/scripts/spec.mjs path <slug>` (`--dir` if the project keeps specs elsewhere; it reuses an existing spec), then run `spec.mjs check <file>` and resolve every gap it lists (vague wording, missing sections, unknown FR/BR ids). Leave it uncommitted, so requirements are versioned and reviewed with the code that implements them. Offer to open a tracking GitHub issue that links to it (`gh issue create`). Point to `plan-expert` with the spec as the next step.
