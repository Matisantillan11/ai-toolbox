----
For code-change requests, use the ai-toolbox `orchestrate` skill: it ends at an uncommitted diff verified by `verify-task`, reported in the format the Stop hook checks. Answer questions and trivial edits directly.

Agents never commit, push, or open PRs; the guard hook blocks it. The user reviews and commits.

Memory: after a task, follow the orchestrate skill's closeout — project conventions go where the project records them; otherwise `mcp__ai__toolbox__nkn_learn` (cross-project lessons under `project: "shared"`), without asking first.

Token usage is collected automatically by `hooks/token-collector.mjs`; never report or estimate tokens. Tag it by writing `[ai-toolbox] intent=<intent>` on its own line once the request is classified.

The ai-toolbox MCP runs locally via `.mcp.json` (`pnpm --dir <path-to-ai-toolbox>/tools/learn-tool run mcp:start`).

Toolbox development: the checks in `.ai-toolbox/project.json` (toolbox, learn-tool and analytics-tool tests) must pass; `verify.mjs` runs them all. Layout, test tiers and how to add a skill, check or agent: `docs/DEVELOP.md`.
----
