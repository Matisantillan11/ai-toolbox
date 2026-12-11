# AI Toolbox — Claude Code Plugin + OpenCode Pack

A Claude Code plugin and OpenCode-compatible pack with a curated set of skills, hooks and tools for software teams. Covers accessibility auditing, code review, project initialization, design system documentation, and end-to-end feature planning kept in the GitHub repo.

---

## What's inside

### Skills

Skills are reusable workflows invoked with a `/` command directly in Claude Code. Each skill is independent and can be used on its own.

| Skill | Command | What it does |
|---|---|---|
| **init-project** | `/init-project` | Scans the codebase and generates an `AGENTS.md` with the detected stack, structure, and dev commands. Run this first on any new project. |
| **orchestrate** | `/orchestrate` | Entry point for code-change work: states the goal (an uncommitted, verified diff), when each other skill helps, when delegating to a sub-agent pays off, and the completion criteria the Stop hook checks. |
| **code-review** | `/code-review` | Read-only review against the project's own rules first (non-negotiables, Definition of Done), then correctness and structure. |
| **security-auditor** | `/security-auditor` | Reviews the uncommitted diff (or a branch diff) for security flaws and runs stack-native dependency audits when available. |
| **a11y-auditor** | `/a11y-auditor` | Audits code or components for accessibility barriers against WCAG 2.2 (A, AA, AAA). Auto-detects web vs. mobile stack. |
| **feature-discovery** | `/feature-discovery` | Acts as a functional analyst to gather all feature requirements through structured questioning. Writes the spec to `docs/specs/` and can open a tracking GitHub issue. |
| **plan-expert** | `/plan-expert` | Turns a description, spec or GitHub issue into a short SDD with verifiable acceptance criteria and ordered subtasks, written to `docs/plans/YYYY-MM-DD-<slug>.md` (or where the project's instructions say) so the plan is reviewed and versioned with the code. |
| **design-expert** | `/design-expert` | Extracts every confirmed design decision (color tokens, typography roles, radius, spacing, elevation, components, dark mode) and writes or reconciles a canonical `DESIGN.md`: YAML token front matter + fixed-order body referencing tokens as `{group.key}`, gated by a validation checklist. |
| **design-system-docs** | `/design-system-docs` | Audits Storybook against a fixed baseline (Storybook 10, addon-docs/a11y/vitest, Chromatic, Vitest browser project, CSF3 co-located stories with `AllVariants` + `play` tests, Foundations MDX mirroring `DESIGN.md`) and outputs a scored, file-level gap report — or an exact setup plan when Storybook is absent. |
| **component-scout** | `/component-scout` | Reads `DESIGN.md` and the Storybook docs, inventories every UI component and POC, classifies the request as component / poc / detect, maps each need to reuse / extend / new, recommends a composition pattern when it helps, and returns a reuse report or an implementation proposal. Read-only. |
| **design-system-setup** | `/design-system-setup` | End-to-end design system setup. Runs `design-expert` → `design-system-docs` → `plan-expert` in sequence to document the design system, audit or plan Storybook, and write the execution plan into the repo. |
| **verify-task** | `/verify-task` | Completion check, run once on the final diff: the project's checks through `scripts/verify.mjs` (verdict from exit codes), then code-review and the acceptance criteria. |

### How it works: skills, not sub-agent roles

The toolbox is one agent — the session you talk to — using skills, following Anthropic's [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/): fixed specialist roles, mandatory delegation and per-step review gates add cost without adding accuracy on current models. So:

- **Skills explain the goal, the why and when to use them**, not scripted steps. There are no role personas or urgency boosters (a test enforces it).
- **Claude decides when to delegate.** `orchestrate` says when a sub-agent pays off (parallel independent work, or a wide search whose detail shouldn't fill the main context) and leaves the call to Claude.
- **One completion check at the end**, not a reviewer after every step: `verify-task` on the final diff, with specific failures fed back for at most 3 rounds.
- **Guarantees live in code, not prompts:** the guard hook blocks unsafe commands, `verify.mjs` decides pass/fail, and the Stop hook enforces the final report.

> **How to use:** describe the change in natural language; the orchestrate skill takes it from there. Runs end at an uncommitted, verified diff — you review, commit, and open the PR with the project's own tooling.

### Guardrails and verification (all runtimes)

- **Guard** (`hooks/guard-core.mjs`): blocks git history writes (`commit`, `push`, `reset --hard`, `clean -f`, `rebase`, `merge`, `branch -D`, `stash drop`), `gh pr create|merge`, reading or editing `.env*` files (except `.env.example`), and `rm -r` outside the working directory. Wired as a PreToolUse hook for Claude Code and Codex (`hooks/guard.mjs`) and as an OpenCode plugin (`opencode-plugin/guard-plugin.mjs`). Antigravity has no tool hooks — rely on its own approval settings there. Disable with `AI_TOOLBOX_GUARD=off`.
- **Verify** (`skills/verify-task/scripts/verify.mjs`): runs the project's checks and derives PASS/FAIL from exit codes. Checks come from `.ai-toolbox/project.json` (`{"verify": {"<name>": "<command>"}}`) or, for Node projects, the `types`/`lint`/`format`/`test`/`build` package.json scripts. No checks found = unconfigured, never a pass. Each run stamps the verdict and a fingerprint of the working tree it verified into the git dir (`ai-toolbox-verify.json`).
- **Report guard** (`hooks/report-guard.mjs`, Stop hook for Claude Code and Codex): applies when the session is tagged with a code-change intent and the turn edited files or delegated, and also when nothing is tagged but the turn edited a non-doc file (so skipping `orchestrate` doesn't skip verification). The final message must then contain `## Changes`, `## Verification`, `## Acceptance criteria`, `## Open risks` and `## Memory` (what was recorded for the next session, or "Nothing new"), and the verify stamp must match the current working tree. Otherwise it blocks the stop once with the specific gap; the second stop always goes through, so it can't loop. Disable with `AI_TOOLBOX_GUARD=off`. OpenCode and Antigravity don't run it.
- **Session context** (SessionStart hook, Claude Code and Codex): one short instruction loaded at the start of every session — tag code-change work with its intent, and record lessons in the project docs or NKN. Skills load only when used; this reaches every session.
- **Evals** (`evals/run.mjs`): runs reference tasks through `claude`, `codex` or `opencode` in throwaway worktrees and scores each with verify plus the task's own acceptance check. `evals/tasks.json` holds reference tasks for this repo (run them before and after a harness change and compare pass rate and tokens); `evals/tasks.example.json` shows the format for your own projects.

Run the toolbox tests (guard, report guard, verify, structure, evals) with `node --test scripts/*.test.mjs`.

---

## Requirements

- [Claude Code](https://claude.ai/code) CLI installed
- [GitHub CLI](https://cli.github.com) (`gh`) authenticated for the repo (issues are read and created with it)
- A GitHub personal access token (for the GitHub MCP server)

---

## Installation

### MCP runtime

This repository ships two self-contained Node.js workspaces:

- `learn-tool/` for NKN access.
- `analytics-tool/` for the analytics database: real token usage collected from transcripts, plus the analytics-needs CLI.

`learn-tool/` hosts the unified MCP server (NKN tools only) and `analytics-tool/` keeps the analytics service, token collector, and CLI isolated. The MCP server is meant to be started as a local process through `pnpm`, not from a GitHub URL.

```bash
cd learn-tool && pnpm install
```

`analytics-tool/` has no dependencies; it needs Node.js 22.5+ for the built-in `node:sqlite`.

Supported clients can load the unified ai-toolbox MCP from their user config so agents can call `mcp__ai__toolbox__nkn_recall`, `mcp__ai__toolbox__nkn_learn`, `mcp__ai__toolbox__nkn_update`, and `mcp__ai__toolbox__nkn_delete` directly. The SQLite databases stay at `~/.ai-toolbox/nkn.db` and `~/.ai-toolbox/analytics.db` by default, or you can override them with `AI_TOOLBOX_NKN_DB_PATH` and `AI_TOOLBOX_ANALYTICS_DB_PATH`.

Important:
- MCP server entries must point to a local checked-out copy of this repository.
- Do not use a GitHub URL like `https://github.com/Matisantillan11/ai-toolbox/learn-tool` in client config.
- Prefer an absolute filesystem path when configuring a client manually.

### Using learn-tool

Install dependencies once:

```bash
cd learn-tool && pnpm install
```

Run the local validation commands:

```bash
cd learn-tool && pnpm run check
cd learn-tool && pnpm test
```

Initialize the SQLite database manually if needed:

```bash
node learn-tool/src/cli/nkn.js init
```

Query past learnings from the CLI:

```bash
node learn-tool/src/cli/nkn.js query --term "auth flow"
```

Persist a learning from the CLI:

```bash
node learn-tool/src/cli/nkn.js log \
  --project "ai-toolbox" \
  --topic "Architecture" \
  --decision "Use the learn-tool MCP for NKN access" \
  --reasoning "Centralizes memory access for all agents"
```

Update an existing learning from the CLI:

```bash
node learn-tool/src/cli/nkn.js update \
  --id 1 \
  --decision "Use the ai-toolbox NKN MCP for memory access"
```

Delete an existing learning from the CLI:

```bash
node learn-tool/src/cli/nkn.js delete --id 1
```

Start the MCP server through the package script:

```bash
cd learn-tool && pnpm run mcp:start
```

Sensitive values such as decision bodies, reasoning text, and raw payloads are redacted from logs by default. The ai-toolbox guidance now treats learning as automatic, and stale memories can also be updated or deleted automatically through the MCP tools.

### Token usage

Token usage is measured, not reported by the model. On Claude Code, `hooks/token-collector.mjs` runs on `Stop`, `SubagentStop` and `SessionEnd`. Each run spawns a detached process that waits a few seconds for Claude Code to flush the transcript, re-reads the whole session — `<session>.jsonl` plus every `<session>/subagents/agent-*.jsonl` — and upserts one row per turn and per sub-agent run into `token_usage` in `~/.ai-toolbox/analytics.db`:

| Column | Meaning |
| --- | --- |
| `input_tokens` | Uncached input sent to the model |
| `cache_read_tokens` / `cache_creation_tokens` | Input read from / written to the prompt cache |
| `output_tokens` | What the model generated (thinking included) |
| `kind`, `agent_name`, `parent_run_id` | `turn` (`main`) or `agent` (its type — sub-agents Claude chose to spawn), linked to the turn that spawned it |
| `description` | What the run was about: a turn's prompt (first 200 characters, injected tags stripped), or the description Claude gave a sub-agent. The dashboard shows the session's first one as its summary. |
| `intent` | The orchestrator's classification, or `NULL` |
| `skills` | Skills used in the run, measured from the transcript: the model's `Skill` tool calls and `/commands` you typed (JSON array). Shown as badges per run in the dashboard. |

Each API response is counted once: Claude Code writes one transcript line per content block and repeats the same `usage` on each, so lines are deduplicated by message id. The `session_token_usage` view totals what was asked (`total_input_tokens`) against what was generated (`output_tokens`) per session.

`intent` only comes from the orchestrator: after classifying a request it writes `[ai-toolbox] intent=<intent>` on a line of its own; sub-agents spawned in that turn inherit it. A turn without that line stays `NULL`; nothing is inferred. Set `AI_TOOLBOX_TOKEN_COLLECTOR=off` to disable collection; errors go to `~/.ai-toolbox/token-collector.log`. On OpenCode the `opencode-plugin/` analytics plugin writes the same table from OpenCode's message token counts.

### Using analytics-tool

Run the local validation commands:

```bash
cd analytics-tool && pnpm run check
cd analytics-tool && pnpm test
```

Initialize the SQLite database manually if needed:

```bash
node analytics-tool/src/cli/analytics-needs.js init
```

Trace analytics information from the CLI:

```bash
node analytics-tool/src/cli/analytics-needs.js trace \
  --project "analytics-app" \
  --area "Dashboard" \
  --trace "Track onboarding funnel events" \
  --details "We need event coverage for signup, onboarding, and first report creation." \
  --priority "high"
```

If you want to configure the ai-toolbox MCP manually, first make sure this repository exists locally on disk and `learn-tool/` has its dependencies installed. Then add the server to the relevant user config:

Claude / Antigravity style JSON:

```json
{
  "mcpServers": {
    "ai__toolbox": {
      "command": "pnpm",
      "args": [
        "--dir",
        "/Users/matisantillandev/Desktop/Projects/ai-toolbox/learn-tool",
        "--silent",
        "run",
        "mcp:start"
      ]
    }
  }
}
```

OpenCode JSON:

```json
{
  "mcp": {
    "ai__toolbox": {
      "type": "local",
      "command": [
        "pnpm",
        "--dir",
        "/Users/matisantillandev/Desktop/Projects/ai-toolbox/learn-tool",
        "--silent",
        "run",
        "mcp:start"
      ],
      "enabled": true
    }
  }
}
```

Codex TOML:

```toml
[mcp_servers.ai__toolbox]
command = "pnpm"
args = ["--dir", "/Users/matisantillandev/Desktop/Projects/ai-toolbox/learn-tool", "--silent", "run", "mcp:start"]
```

Notes:
- Replace the path above with the real absolute path on your machine.
- Avoid `~` in config paths or command arguments; many runners do not expand it reliably.
- The value for `--dir` must be a local directory containing `learn-tool/package.json`.
- A GitHub URL cannot be used here because MCP must launch a local process.

### Option 1 — Install directly in Claude Code through the marketplace

Add the marketplace, then install the plugin from it:

```bash
claude plugin marketplace add Matisantillan11/ai-toolbox
claude plugin install ai-toolbox@matisantillan11-ai-toolbox --scope user
```

If the marketplace already exists, refresh it first:

```bash
claude plugin marketplace update matisantillan11-ai-toolbox
```

---

### Option 2 — Clone locally for development

Use this option if you want to modify skills or develop your own on top of this plugin.

**1. Clone the repository**

Pick a permanent location on your machine — this folder needs to stay there as long as you want the plugin active.

```bash
git clone https://github.com/Matisantillan11/ai-toolbox ~/tools/ai-toolbox
```

**2. Load the plugin locally while developing**

```bash
claude --plugin-dir ~/tools/ai-toolbox
```

This loads the local checkout directly for the current Claude session, which is the safest path while iterating on plugin files.

**3. Keep it up to date**

Since the plugin runs from your local clone, updating is a regular `git pull`:

```bash
cd ~/tools/ai-toolbox && git pull
```

---

### Option 3 — Unified Installer for Claude, Antigravity, OpenCode, and Codex

Use the single installer from the root of the project where you want project-local assets installed. It will:
- maintain a local ai-toolbox checkout in `~/.ai-toolbox/repo`
- install `learn-tool` dependencies with `pnpm`
- write or update `~/.claude.json` when Claude is selected
- write or update `~/.config/opencode/opencode.json` when OpenCode is selected
- write or update `~/.gemini/antigravity/mcp_config.json` when Antigravity is selected
- write or update `~/.codex/config.toml` when Codex is selected
- install the selected Claude, Antigravity, OpenCode, and/or Codex assets

Interactive mode:
- uses a checkbox-style selector in the terminal
- press `space` to toggle a CLI and `enter` to confirm

```bash
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh)
```

Non-interactive examples:

```bash
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh) --targets claude
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh) --targets antigravity,opencode
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh) --targets codex
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh) --targets all
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh) --targets opencode --global-opencode
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh) --targets opencode,codex --force-clean
```

Target behavior:
- `claude`: adds the ai-toolbox marketplace and installs `ai-toolbox@matisantillan11-ai-toolbox`
- `antigravity`: installs native Knowledge Items into `.gemini/`
- `opencode`: installs skills into `.opencode/skills/` and the guard and analytics plugins into `.opencode/plugins/`
- `codex`: installs skills into `.agents/skills/` and configures Codex MCP in `~/.codex/config.toml`

MCP behavior:
- `learn-tool` is installed locally at `~/.ai-toolbox/repo/learn-tool`
- when `claude` is selected, `~/.claude.json` is updated with the `ai__toolbox` server entry
- when `opencode` is selected, `~/.config/opencode/opencode.json` is updated with the same server in the OpenCode `mcp` section (a `default_agent: orchestrator-agent` left by an earlier version is removed)
- when `antigravity` is selected, `~/.gemini/antigravity/mcp_config.json` is updated with the same server
- when `codex` is selected, `~/.codex/config.toml` is updated with the same server as a Codex MCP entry

Important:
- The toolbox ships no agents; installs remove the sub-agents earlier versions installed.
- `--force-clean` removes only AI Toolbox-managed assets for the selected targets before reinstalling.
- Nothing pins a model or effort, so you choose them per task.

---

### Verify the setup

Open Claude Code in any project and run:

```
/init-project
```

If the skill runs and produces an `AGENTS.md` file, the plugin is working.

---

## Usage

### Skills

All skills accept optional arguments. Run without arguments and the skill will ask for what it needs.

```bash
# Scan the project and generate AGENTS.md
/init-project

# Review only files changed against main
/code-review --base-branch main

# Audit for WCAG AA compliance (default)
/a11y-auditor

# Audit for WCAG AAA compliance
/a11y-auditor --level AAA

# Start a feature discovery session
/feature-discovery

# Start with an initial idea
/feature-discovery --description "Allow users to export reports as PDF"

# Plan from a GitHub issue
/plan-expert --issue 42

# Plan from a description
/plan-expert --description "Build a user authentication flow with email and OAuth"

# Document the project's design system
/design-expert

# Audit or plan Storybook documentation
/design-system-docs

# Full design system setup (design-expert + design-system-docs + plan-expert)
/design-system-setup

# Deliver a change end to end (ends at an uncommitted, verified diff)
/orchestrate Add email validation to the signup form

# Verify the current uncommitted changes deterministically
node skills/verify-task/scripts/verify.mjs
```

### Natural language

Describe the task; the skill descriptions tell Claude which one fits.

```
"I want to plan the user notification system"      # feature-discovery / plan-expert
"Set up the design system for this project"        # design-system-setup
"Implement issue #42 and leave it verified"       # orchestrate
```

---

## Project structure

```
ai-toolbox/
├── .claude-plugin/
│   └── plugin.json                      # Plugin metadata
├── learn-tool/
│   ├── package.json                     # Dedicated Node.js workspace for the NKN tool
│   ├── src/
│   │   ├── cli/nkn.js                   # Local NKN CLI for init/query/log
│   │   ├── mcp/server.js                # MCP server exposing learn/recall
│   │   └── nkn/                         # Shared SQLite-backed NKN core
│   └── test/
│       └── nkn-service.test.js          # NKN service coverage
├── skills/
│   ├── a11y-auditor/
│   │   └── SKILL.md
│   ├── code-review/
│   │   └── SKILL.md
│   ├── component-scout/
│   │   └── SKILL.md
│   ├── design-expert/
│   │   └── SKILL.md
│   ├── design-system-docs/
│   │   └── SKILL.md
│   ├── design-system-setup/
│   │   └── SKILL.md
│   ├── feature-discovery/
│   │   └── SKILL.md
│   ├── init-project/
│   │   └── SKILL.md
│   ├── orchestrate/
│   │   └── SKILL.md                     # Entry point: goal, when to use each skill or a sub-agent, completion criteria
│   ├── plan-expert/
│   │   └── SKILL.md
│   └── verify-task/
│       ├── SKILL.md
│       └── scripts/verify.mjs           # Deterministic check runner
├── hooks/
│   ├── guard-core.mjs                   # Shared guard rules (all runtimes)
│   ├── guard.mjs                        # PreToolUse hook for Claude Code + Codex
│   ├── report-guard.mjs                 # Stop hook: final report sections + verify ran on the final diff
│   └── token-collector.mjs              # Token usage from transcripts
├── evals/
│   ├── run.mjs                          # Trust evals across runtimes
│   └── tasks.json                       # Reference tasks for this repo
└── README.md
```

---

## Adding a new skill

1. Create a new directory under `skills/`:
   ```bash
   mkdir skills/my-skill
   ```

2. Create `skills/my-skill/SKILL.md` with this frontmatter:
   ```markdown
   ---
   name: my-skill
   description: One-line description of when and why to use this skill.
   argument-hint: [--option <value>]
   allowed-tools: Read Grep Glob Bash AskUserQuestion
   ---

   # my-skill

   The goal, why it matters, and what "done" looks like. Prescribe steps only where
   their order or completeness matters; no role personas or IMPORTANT/MUST boosters.
   ```

3. The skill is immediately available as `/my-skill` in any project where this plugin is enabled.

---

## MCP servers

| Server | Type | Purpose |
|---|---|---|
| `nkn` | stdio | Local SQLite-backed project memory for recall and user-confirmed learn operations |
| `github` | HTTP | GitHub repository operations via the Copilot MCP endpoint |

The MCP configuration is automatically picked up by Claude Code as a project-scoped config. Tokens are read from environment variables — never committed to the repo.
