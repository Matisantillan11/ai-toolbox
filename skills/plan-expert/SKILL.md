---
name: plan-expert
description: Turns a GitHub issue, spec or description into a short design (SDD) with verifiable acceptance criteria and, when the work is big enough, ordered subtasks — written as a Markdown plan in the repo so it is reviewed and versioned with the code. Use before non-trivial or multi-area changes.
argument-hint: [--issue <number>] [--description "<text>"]
allowed-tools: Read Grep Glob Bash Write AskUserQuestion
---

# plan-expert

A plan exists so the user can agree on the approach before code is written, and so "done" has a concrete definition that `verify-task` can check. Size it to the work: a two-file change needs a few lines; a cross-cutting feature needs the full design.

**Input:** a description, a GitHub issue (`--issue`, read with `gh issue view <n> --comments`), a spec under `docs/specs/`, or a combination (the description narrows the rest). Nothing given → ask what to plan.

**Ground it in the code.** Read the project instructions and the area the change touches — existing patterns, shared utilities, naming, tests — so the plan fits the codebase instead of an imagined one. Don't invent details: mark real ambiguity as `⚠️ Clarify: <question>` and ask.

**The SDD** covers what applies, and says `N/A` for the rest so a reader knows it was considered:

- **Overview** — what changes, why, user-facing impact
- **Architecture** — where it fits, structural decisions
- **Data model / Interface contracts** — schema, endpoints, props, errors
- **Security & validation** — trust boundaries, authz, sensitive data
- **Acceptance criteria** — each verifiable by reading code or running a command, without asking anyone. This is the section verification depends on most.
- **Out of scope** — what this deliberately doesn't do
- **Testing strategy**

**Subtasks**, when the work is more than one sitting: ordered foundational → dependent, each a `- [ ]` checkbox with context, what and where, its own acceptance criteria, and dependencies — enough that someone could pick it up cold. More than ~10 suggests splitting the work.

**Confirm, then write it to the repo.** Show the plan and wait for the user's go-ahead. Then save it where the project's instructions say plans live, else `docs/plans/YYYY-MM-DD-<slug>.md`; if a plan for the same work already exists, update it instead of adding a second. Put the source (issue URL, spec path, or the original request) at the top; when planning from an issue, offer to comment the plan's path on it so the issue links to the plan. The file stays uncommitted with the rest of the change, so the plan is reviewed and versioned alongside the code it describes, and later sessions can read it instead of re-deriving it. Report the path.
