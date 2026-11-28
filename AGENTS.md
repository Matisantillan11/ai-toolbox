----
For code-change requests, use the ai-toolbox `orchestrate` skill (plan > implement > verify > correct > done, ending at an uncommitted, verified diff). Answer questions and trivial edits directly.

Agents never commit, push, or open PRs; the guard hook blocks it. The user reviews and commits.

Memory: after a task, follow the orchestrate skill's closeout — project conventions go where the project records them; otherwise `mcp__ai__toolbox__nkn_learn` (cross-project lessons under `project: "shared"`), without asking first.

Token usage is collected automatically by `hooks/token-collector.mjs`; never report or estimate tokens. Tag it by writing `[ai-toolbox] intent=<intent>` on its own line once the request is classified.

The ai-toolbox MCP runs locally via `.mcp.json` (`pnpm --dir <path-to-ai-toolbox>/learn-tool run mcp:start`).

Toolbox development: `node --test scripts/*.test.mjs` and `pnpm --dir learn-tool test` must pass.
----
