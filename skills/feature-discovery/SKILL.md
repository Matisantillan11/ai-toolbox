---
name: feature-discovery
description: Turns a rough feature idea into a complete, testable spec through a short structured interview, saved as a Markdown spec in the repo. Use when requirements are unclear or before planning a new feature.
argument-hint: [--description "<initial feature idea>"]
allowed-tools: Read Glob Write Bash AskUserQuestion
---

# feature-discovery

Most rework comes from requirements nobody wrote down. The job is to surface them before planning: challenge vague statements, expose assumptions, and make every requirement testable ("works well" → "responds < 200ms p95").

**Interview in rounds**, a few grouped questions at a time, adapting to the answers; never ask what's already been said, and skip what doesn't apply:

1. **Scope** — the problem behind the requested solution, who it's for, what's explicitly out, why now, and whether it extends something existing.
2. **Behavior** — actions and entry points; data created/read/changed and its states; business rules, limits and permissions; integrations.
3. **Edges** — empty, failure and concurrency cases; performance, security, accessibility and compliance needs; rollout (flags, migrations) and what "done" means beyond "it works".

**The spec** — include only sections with content: summary, problem, target users, goals, out of scope, functional requirements (`FR-01 …`), business rules (`BR-01 …`), permissions, data notes, integrations, non-functional requirements, edge cases, acceptance criteria, open questions. Show it and apply corrections before calling it final.

**Saving** — write the final spec to `docs/specs/YYYY-MM-DD-<slug>.md` (or where the project's instructions say specs live), uncommitted, so requirements are versioned and reviewed with the code that implements them. Offer to open a tracking GitHub issue that links to it (`gh issue create`). Point to `plan-expert` with the spec as the next step.
