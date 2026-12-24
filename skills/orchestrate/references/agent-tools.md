# Tool names per agent

The toolbox skills name tools the way Claude Code does. Under Codex or OpenCode, use the equivalent below; the goal of each step stays the same.

| Skills say | Codex | OpenCode |
|---|---|---|
| `Read`, `Grep`, `Glob` | `shell` (`cat`, `rg`, `ls`) | `read`, `grep`, `glob`, `list` |
| `Edit`, `Write` | `apply_patch` | `edit`, `write`, `patch` |
| `Bash` | `shell` | `bash` |
| `AskUserQuestion` | ask in a plain message and wait | `question` |
| `Agent` / sub-agents | work inline unless the session offers a sub-agent tool | `task` |
| `TodoWrite` | `update_plan` | `todowrite` |
| `mcp__ai__toolbox__nkn_*` | the same tools, served by the `ai__toolbox` MCP server | the same tools, served by the `ai__toolbox` MCP server |

Hooks differ too: Claude Code and Codex run the guard, session context, orchestrate nudge and completion check from `hooks/*.json`. OpenCode runs the guard, token analytics and the orchestrate context as plugins (`hooks/opencode/`), and has no completion check, so run `verify-task` there without being reminded.
