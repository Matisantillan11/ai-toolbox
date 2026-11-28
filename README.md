# AI Toolbox — Claude Code Plugin + OpenCode Pack

A Claude Code plugin and OpenCode-compatible pack with a curated set of skills and agents for software teams. Covers accessibility auditing, code review, project initialization, design system documentation, and end-to-end feature planning workflows backed by ClickUp.

---

## What's inside

### Skills

Skills are reusable workflows invoked with a `/` command directly in Claude Code. Each skill is independent and can be used on its own.

| Skill | Command | What it does |
|---|---|---|
| **init-project** | `/init-project` | Scans the codebase and generates an `AGENTS.md` with the detected stack, structure, and dev commands. Run this first on any new project. |
| **orchestrate** | `/orchestrate` | Entry point for code-change work: classifies the request, loads project context and NKN memory once, and drives plan → implement → verify → correct → done, ending at an uncommitted, verified diff. |
| **code-review** | `/code-review` | Read-only review against the project's own rules first (non-negotiables, Definition of Done), then correctness and structure. |
| **security-auditor** | `/security-auditor` | Reviews the uncommitted diff (or a branch diff) for security flaws and runs stack-native dependency audits when available. |
| **a11y-auditor** | `/a11y-auditor` | Audits code or components for accessibility barriers against WCAG 2.2 (A, AA, AAA). Auto-detects web vs. mobile stack. |
| **feature-discovery** | `/feature-discovery` | Acts as a functional analyst to gather all feature requirements through structured questioning. Outputs a comprehensive spec and optionally creates a ClickUp ticket. |
| **plan-expert** | `/plan-expert` | Takes a ClickUp ticket or a free-form description and breaks it into detailed, ordered subtasks using a structured 8-section template. Creates subtasks on the ClickUp ticket or as a local task list. |
| **design-expert** | `/design-expert` | Extracts every confirmed design decision (color tokens, typography roles, radius, spacing, elevation, components, dark mode) and writes or reconciles a canonical `DESIGN.md`: YAML token front matter + fixed-order body referencing tokens as `{group.key}`, gated by a validation checklist. |
| **design-system-docs** | `/design-system-docs` | Audits Storybook against a fixed baseline (Storybook 10, addon-docs/a11y/vitest, Chromatic, Vitest browser project, CSF3 co-located stories with `AllVariants` + `play` tests, Foundations MDX mirroring `DESIGN.md`) and outputs a scored, file-level gap report — or an exact setup plan when Storybook is absent. |
| **component-scout** | `/component-scout` | Reads `DESIGN.md` and the Storybook docs, inventories every UI component and POC, classifies the request as component / poc / detect, maps each need to reuse / extend / new, recommends a composition pattern when it helps, and returns a reuse report or an implementation proposal. Read-only. |
| **design-system-setup** | `/design-system-setup` | End-to-end design system setup. Runs `design-expert` → `design-system-docs` → `plan-expert` in sequence to document the design system, audit or plan Storybook, and create all execution tasks in ClickUp or locally. |
| **implement-task** | `/implement-task` | Implements an SDD from plan-expert (or resolves verification `blocking_issues`) as production code with tests, left uncommitted. |
| **verify-task** | `/verify-task` | Final gate: runs the project's checks through `scripts/verify.mjs` (verdict from exit codes), then code-review and the SDD acceptance criteria. |

### Agents

The `orchestrate` skill runs in the session you talk to and delegates to these sub-agents (Claude Code subagents cannot spawn subagents, so orchestration never runs inside one). In OpenCode, `orchestrator-agent` is the primary agent and simply runs the `orchestrate` skill.

| Agent | Model | Activated when |
|---|---|---|
| **feature-discovery-agent** | opus | `new_feature` — structured requirement interview → FEATURE_SPEC (+ ClickUp ticket when available). |
| **plan-expert-agent** | opus | `quick_task`, `refactor`, `implementation` without an SDD, or after discovery — produces the SDD. |
| **implement-task-agent** | sonnet | implement and correct steps — writes code + tests, uncommitted. |
| **bug-fix-agent** | opus | `bug_fix` — reproduces with a failing test, finds the root cause, applies the smallest fix, uncommitted. |
| **verify-task-agent** | sonnet | verify step — deterministic checks + code-review + acceptance criteria. |
| **design-system-setup-agent** | sonnet | `design_system` — design-expert → design-system-docs → plan-expert. |
| **component-scout-agent** | sonnet | `design_component` first hop — reuse report or proposal. |
| **orchestrator-agent** | inherit | OpenCode primary agent only. |

> **How to use:** describe the change in natural language; the orchestrate skill routes it. Runs end at an uncommitted, verified diff — you review, commit, and open the PR with the project's own tooling.

### Guardrails and verification (all runtimes)

- **Guard** (`hooks/guard-core.mjs`): blocks git history writes (`commit`, `push`, `reset --hard`, `clean -f`, `rebase`, `merge`, `branch -D`, `stash drop`), `gh pr create|merge`, reading or editing `.env*` files (except `.env.example`), and `rm -r` outside the working directory. Wired as a PreToolUse hook for Claude Code and Codex (`hooks/guard.mjs`) and as an OpenCode plugin (`opencode-plugin/guard-plugin.mjs`). Antigravity has no tool hooks — rely on its own approval settings there. Disable with `AI_TOOLBOX_GUARD=off`.
- **Verify** (`skills/verify-task/scripts/verify.mjs`): runs the project's checks and derives PASS/FAIL from exit codes. Checks come from `.ai-toolbox/project.json` (`{"verify": {"<name>": "<command>"}}`) or, for Node projects, the `types`/`lint`/`format`/`test`/`build` package.json scripts. No checks found = unconfigured, never a pass.
- **Evals** (`evals/run.mjs`): runs reference tasks through `claude`, `codex` or `opencode` in throwaway worktrees and scores each with verify plus the task's own acceptance check. See `evals/tasks.example.json`.

### Workflows (Claude Code only)

Claude Code can also run the delivery routes as [workflows](https://code.claude.com/docs/en/workflows.md): deterministic scripts that call the same agents and skills, but run independent gates in parallel and loop verification failures back automatically. Each step runs in a fresh subagent that receives only what it needs. For example, the security and a11y gates get the diff, not the SDD. Workflows ship in `workflows/` and the plugin exposes them as namespaced slash commands. No workflow commits, pushes or opens a PR.

| Workflow | Command | Replaces route | Flow |
|---|---|---|---|
| **bug-fix** | `/ai-toolbox:bug-fix` | `bug_fix` | bug-fix-agent reproduce → fix → verify-task-agent → security + a11y gates in parallel → correct (any blocking finding, up to 3 rounds) → done (uncommitted) |
| **design-system** | `/ai-toolbox:design-system` (default for the route) | `design_component` | component-scout-agent → user approves the proposal → implement-task-agent (no commit) ⇄ verify-task-agent (working tree, up to 3 fix rounds) → a11y gate → review summary. Never commits, pushes or opens a PR. Component mode builds in the UI directory (`UI/<Name>` stories); POC mode builds in `_pocs/<name>/` (`POCs/<Name>` stories) and never enters the design system; detect mode only reports. |
| **deliver-task** | `/ai-toolbox:deliver-task` | `quick_task`, `implementation`, `refactor` | plan-expert-agent → implement-task-agent → verify-task-agent → security + a11y gates in parallel → correct (any blocking finding, up to 3 rounds) → done (uncommitted) |

This is a **hybrid** setup. Agents and skills stay the portable source of truth. Codex, OpenCode, and Antigravity do not support workflows, and their installers never copy `workflows/`; there the orchestrator runs the same hops sequentially. Workflow agents cannot ask questions mid-run: when a decision is missing they return `needs_input`, and the main session asks you and relaunches.

Run the toolbox tests (workflows, guard, verify, structure, evals) with `node --test scripts/*.test.mjs`.

---

## Requirements

- [Claude Code](https://claude.ai/code) CLI installed
- A ClickUp account with API access (for skills that create/read tickets)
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
| `kind`, `agent_name`, `parent_run_id` | `turn` (`main`) or `agent` (its type), linked to the turn that spawned it |
| `intent` | The orchestrator's classification, or `NULL` |

Each API response is counted once: Claude Code writes one transcript line per content block and repeats the same `usage` on each, so lines are deduplicated by message id. The `session_token_usage` view totals what was asked (`total_input_tokens`) against what was generated (`output_tokens`) per session.

`intent` only comes from the orchestrator: after classifying a request it writes `[ai-toolbox] intent=<intent>` on a line of its own, and repeats it in every delegation and workflow prompt. A turn without that line stays `NULL`; nothing is inferred. Set `AI_TOOLBOX_TOKEN_COLLECTOR=off` to disable collection; errors go to `~/.ai-toolbox/token-collector.log`. On OpenCode the `opencode-plugin/` analytics plugin writes the same table from OpenCode's message token counts.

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
- `opencode`: installs skills into `.opencode/skills/`, agents into `.opencode/agents/`, and analytics plugins into `.opencode/plugins/`
- `codex`: installs skills into `.agents/skills/`, exports custom agents into `.codex/agents/`, and configures Codex MCP in `~/.codex/config.toml`

MCP behavior:
- `learn-tool` is installed locally at `~/.ai-toolbox/repo/learn-tool`
- when `claude` is selected, `~/.claude.json` is updated with the `ai__toolbox` server entry
- when `opencode` is selected, `~/.config/opencode/opencode.json` is updated with the same server in the OpenCode `mcp` section and sets `default_agent` to `orchestrator-agent`
- when `antigravity` is selected, `~/.gemini/antigravity/mcp_config.json` is updated with the same server
- when `codex` is selected, `~/.codex/config.toml` is updated with the same server as a Codex MCP entry

Important:
- OpenCode agents are exported without pinning a model.
- OpenCode agents do not preload skills.
- Codex custom agents are exported without pinning a model.
- Codex does not auto-run these agents; they stay available for explicit use or delegation.
- `--force-clean` removes only AI Toolbox-managed assets for the selected targets before reinstalling.
- This is intentional so users can choose the right model, agent, and skill per task.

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

# Plan from a ClickUp ticket
/plan-expert --ticket-id abc123xyz

# Plan from a description
/plan-expert --description "Build a user authentication flow with email and OAuth"

# Document the project's design system
/design-expert

# Audit or plan Storybook documentation
/design-system-docs

# Full design system setup (design-expert + design-system-docs + plan-expert)
/design-system-setup

# Deliver a change end to end (plan → implement → verify → correct → done, uncommitted)
/orchestrate Add email validation to the signup form

# Verify the current uncommitted changes deterministically
node skills/verify-task/scripts/verify.mjs
```

### Agents

Agents are invoked by describing the task naturally — Claude Code selects the right agent automatically based on what you ask. They are also accessible via `/agents`.

```
# Feature planning
"I want to plan a new feature"
"Let's plan the user notification system"

# Design system setup
"Set up the design system for this project"
"I want to document our design system and plan the Storybook work"

# Task implementation
"Implement ticket CU-abc123"
"Work on this task and leave it verified for my review"
```

---

## Project structure

```
ai-toolbox/
├── .claude-plugin/
│   └── plugin.json                      # Plugin metadata
├── agents/
│   ├── orchestrator-agent.md            # OpenCode primary agent — runs the orchestrate skill
│   ├── feature-discovery-agent.md       # Sub-agent: requirement interviews
│   ├── plan-expert-agent.md             # Sub-agent: technical decomposition
│   ├── implement-task-agent.md          # Sub-agent: code + tests, uncommitted
│   ├── bug-fix-agent.md                 # Sub-agent: reproduce + minimal fix
│   ├── design-system-setup-agent.md     # Sub-agent: design system pipeline
│   └── component-scout-agent.md         # Sub-agent: component inventory + proposal
├── workflows/                           # Claude Code-only orchestration (not installed for Codex/OpenCode)
│   ├── bug-fix.js                       # bug_fix pipeline: reproduce → fix → verify → correct → done
│   ├── deliver-task.js                  # quick_task / implementation / refactor pipeline
│   └── design-system.js                 # design_component pipeline: scout → approve → build → verify (no commit)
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
│   ├── implement-task/
│   │   └── SKILL.md
│   ├── init-project/
│   │   └── SKILL.md
│   ├── orchestrate/
│   │   └── SKILL.md                     # Entry point: routing, correct loop, memory closeout
│   ├── plan-expert/
│   │   └── SKILL.md
│   └── verify-task/
│       ├── SKILL.md
│       └── scripts/verify.mjs           # Deterministic check runner
├── hooks/
│   ├── guard-core.mjs                   # Shared guard rules (all runtimes)
│   ├── guard.mjs                        # PreToolUse hook for Claude Code + Codex
│   └── token-collector.mjs              # Token usage from transcripts
├── evals/
│   └── run.mjs                          # Trust evals across runtimes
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
   effort: low|medium|high
   ---

   # my-skill

   Instructions for Claude to follow when this skill is invoked...
   ```

3. The skill is immediately available as `/my-skill` in any project where this plugin is enabled.

---

## Adding a new agent

1. Create a new file under `agents/`:
   ```bash
   touch agents/my-agent.md
   ```

2. Write the agent file with this frontmatter:
   ```markdown
   ---
   name: my-agent
   description: >
     Sub-agent: invoked by the orchestrate flow when [X intent] is detected.
     [What it does]. Do not invoke directly.
   model: claude-opus-4-6
   color: blue
   effort: medium
   tools:
     - AskUserQuestion
     - Read
     - Bash
   skills:
     - skill-one
     - skill-two
   ---

   Agent orchestration instructions...
   ```

   **Important:** All agents in this plugin are sub-agents, routed by the `orchestrate` skill.
   Register new agents in its Route table, use a model alias (`opus`/`sonnet`/`haiku`/`inherit`),
   and keep `node --test scripts/*.test.mjs` green (it enforces references and size budgets).

3. Use the `skills` frontmatter field to preload skills. This ensures skills execute inline in the agent's context rather than being delegated to a subagent.

> **Note:** If you want the workflow to also be available as a `/` command, create a matching skill under `skills/my-agent/SKILL.md` with `allowed-tools` instead of `tools` and the same body. Both files can coexist — the agent handles auto-selection, the skill handles direct invocation.

---

## MCP servers

| Server | Type | Purpose |
|---|---|---|
| `nkn` | stdio | Local SQLite-backed project memory for recall and user-confirmed learn operations |
| `github` | HTTP | GitHub repository operations via the Copilot MCP endpoint |
| `clickup` | HTTP | ClickUp task management — read tickets, create tasks and subtasks |

The MCP configuration is automatically picked up by Claude Code as a project-scoped config. Tokens are read from environment variables — never committed to the repo.
