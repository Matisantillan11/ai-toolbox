# AI Toolbox — skills and tools for Claude Code, Codex and OpenCode

One source of skills, hooks and local tools, installed into Claude Code, Codex and OpenCode, with a curated set of skills, hooks and tools for software teams. Covers accessibility auditing, code review, project initialization, design system documentation, and end-to-end feature planning kept in the GitHub repo.

---

## What's inside

### Skills

Skills are reusable workflows invoked with a `/` command directly in Claude Code. Each skill is independent and can be used on its own.

| Skill | Command | What it does |
|---|---|---|
| **init-project** | `/init-project` | Writes or updates the docs that rule agents' work: `AGENTS.md`, `CLAUDE.md`, `FOUNDATIONS.md`, `DESIGN.md`, `SEO.md`, `ACCESSIBILITY.md` and `SECURITY.md`, specific to the project. Single app: all at the root. Monorepo: the root keeps `AGENTS.md` and `CLAUDE.md`, each app gets its own docs by kind (frontend, backend, library). `scripts/docs-plan.mjs` decides placement, `scripts/docs-check.mjs` gates the result. Run this first on any project. |
| **nextjs-best-practices** | `/nextjs-best-practices` | Writes or updates a Next.js `FOUNDATIONS.md` for the installed Next/React versions (or the latest stable on a blank project), from the project's real conventions. |
| **nodejs-best-practices** | `/nodejs-best-practices` | Writes or updates a backend `FOUNDATIONS.md` (Node + TypeScript, Hono, Drizzle, PostgreSQL) for the installed versions, or the current LTS / latest stable on a blank project. `scripts/versions.mjs` resolves them. |
| **orchestrate** | `/orchestrate` | Entry point for code-change work. Runs the spec-driven workflow (see below) and ends at a verified diff with the completion report the Stop hook checks. |
| **tech-debt-auditor** | `/tech-debt-auditor` | Audits tech debt against the project's own docs (the ones `init-project` writes) and general signals: architecture, code health, testing, dependencies, security, frontend and docs. `scripts/debt-scan.mjs` collects the evidence per app; `scripts/debt-score.mjs` writes `docs/tech-debt-audit/result-<date>.md` with a 0–100 score (100 = no debt), grade, risk level, effort and p0–p3 findings, plus the trend since the previous audit. |
| **security-auditor** | `/security-auditor` | Reviews the uncommitted diff (or a branch diff) for security flaws and runs stack-native dependency audits when available. |
| **a11y-auditor** | `/a11y-auditor` | Audits code or components for accessibility barriers against WCAG 2.2 (A, AA, AAA). Auto-detects web vs. mobile stack. |
| **explore** | `/explore` | Read-only context before a change: code first (the source of truth), then living specs, completed changes and memory. `scripts/related.mjs` finds the specs, open and past changes, and code that mention the request in one call. Writes nothing; open questions push the work to `propose`. |
| **impact** | `/impact` | Rates reach (callers, contracts, external consumers) and risk (criticality, reversibility, observability). `scripts/impact.mjs` turns the ratings and touched paths into a tier: low works inline, medium/high go to `propose`. |
| **propose** | `/propose` | Interviews, designs and drafts the change in chat until you approve it, then writes `docs/changes/<name>/`: `proposal.md`, delta specs, `design.md` and vertical-slice `tasks.md`. Never writes code. |
| **apply** | `/apply <name>` | Implements an approved change task by task, checking each one off, then runs `unslop`. Stops when `docs/changes/<name>/` doesn't exist. |
| **sync** | `/sync <name>` | After verify, merges the ADDED/MODIFIED/REMOVED delta specs into `docs/specs/<capability>/spec.md` and moves the change to `docs/completed/<name>/`. All or nothing. |
| **design-expert** | `/design-expert` | Extracts every confirmed design decision (color tokens, typography roles, radius, spacing, elevation, components, dark mode) and writes or reconciles a canonical `DESIGN.md`: YAML token front matter + fixed-order body referencing tokens as `{group.key}`, gated by a validation checklist. |
| **design-system-docs** | `/design-system-docs` | Audits Storybook against a fixed baseline (Storybook 10, addon-docs/a11y/vitest, Chromatic, Vitest browser project, CSF3 co-located stories with `AllVariants` + `play` tests, Foundations MDX mirroring `DESIGN.md`) and outputs a scored, file-level gap report — or an exact setup plan when Storybook is absent. |
| **frontend-craft** | `/frontend-craft` | UX and visual-craft standard for frontend work, adapted from a design-review agent: surface mode and primary task, heuristics and personas, hierarchy and scale, the generic "AI slop" tells, and trust gaps (states, overflow, double submit, unsafe links). `scripts/ui-scan.mjs` flags what code can decide; values `DESIGN.md` declares count as the scale. Called by `propose`, `apply` and `verify-task` for frontend or fullstack work, next to `a11y-auditor`. |
| **component-scout** | `/component-scout` | Reads `DESIGN.md` and the Storybook docs, inventories every UI component and POC, classifies the request as component / poc / detect, maps each need to reuse / extend / new, recommends a composition pattern when it helps, and returns a reuse report or an implementation proposal. Read-only. |
| **design-system-setup** | `/design-system-setup` | End-to-end design system setup. Runs `design-expert` → `design-system-docs` → `propose` in sequence to document the design system, audit or plan Storybook, and write the change proposal into the repo. |
| **verify-task** | `/verify-task` | Report-only completion check, run once on the final diff: the project's checks through `scripts/verify.mjs` (verdict from exit codes), the agent's built-in review (`/code-review`, Codex `/review`), and a Completeness / Correctness / Coherence scorecard against the change's artifacts, with Critical / Warning / Suggestion issues and an archive-readiness verdict. |

### The development workflow

![ai-toolbox development workflow](docs/workflow/workflow.png)

The source is [workflow.json](docs/workflow/workflow.json), rendered with [archify](https://github.com/tt-a1i/archify) (`archify deliver workflow docs/workflow/workflow.json <out>.html` for the interactive version).

A verify that isn't archive-ready sends the work back to `apply` (implementation gaps, at most 3 rounds) or to `propose` (a wrong requirement). Change folders live in `docs/changes/<name>/`, living specs in `docs/specs/<capability>/spec.md`, archived changes in `docs/completed/<name>/`; the format is in [change-format.md](skills/propose/references/change-format.md).

### How it works: skills, not sub-agent roles

The toolbox is one agent — the session you talk to — using skills, following Anthropic's [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/): fixed specialist roles, mandatory delegation and per-step review gates add cost without adding accuracy on current models. So:

- **Skills explain the goal, the why and when to use them**, not scripted steps. There are no role personas or urgency boosters (a test enforces it).
- **Claude decides when to delegate.** `orchestrate` says when a sub-agent pays off (parallel independent work, or a wide search whose detail shouldn't fill the main context) and leaves the call to Claude.
- **One completion check at the end**, not a reviewer after every step: `verify-task` on the final diff, with specific failures fed back for at most 3 rounds.
- **Guarantees live in code, not prompts:** the guard hook blocks unsafe commands, `verify.mjs` decides pass/fail, and the Stop hook enforces the final report.

> **How to use:** describe the change in natural language; the orchestrate skill takes it from there. Runs end at an uncommitted, verified diff — you review, commit, and open the PR with the project's own tooling.

### Guardrails and verification (all runtimes)

- **Guard** (`hooks/guard-core.mjs`): blocks git history writes (`commit`, `push`, `reset --hard`, `clean -f`, `rebase`, `merge`, `branch -D`, `stash drop`), `gh pr create|merge`, reading or editing `.env*` files (except `.env.example`), and `rm -r` outside the working directory. Wired as a PreToolUse hook for Claude Code and Codex (`hooks/guard.mjs`) and as an OpenCode plugin (`opencode-plugin/guard-plugin.mjs`). Disable with `AI_TOOLBOX_GUARD=off`.
- **Verify** (`skills/verify-task/scripts/verify.mjs`): runs the project's checks and derives PASS/FAIL from exit codes. Checks come from `.ai-toolbox/project.json` (`{"verify": {"<name>": "<command>"}}`) or, for Node projects, the `types`/`lint`/`format`/`test`/`build` package.json scripts. No checks found = unconfigured, never a pass. Each run stamps the verdict and a fingerprint of the working tree it verified into the git dir (`ai-toolbox-verify.json`).
- **Report guard** (`hooks/report-guard.mjs`, Stop hook for Claude Code and Codex): applies when the session is tagged with a code-change intent and the turn edited files or delegated, and also when nothing is tagged but the turn edited a non-doc file (so skipping `orchestrate` doesn't skip verification). The final message must then contain `## Changes`, `## Verification`, `## Acceptance criteria`, `## Open risks` and `## Memory` (what was recorded for the next session, or "Nothing new"), and the verify stamp must match the current working tree. Otherwise it blocks the stop once with the specific gap; the second stop always goes through, so it can't loop. Disable with `AI_TOOLBOX_GUARD=off`. OpenCode doesn't run it.
- **Session context** (SessionStart hook, Claude Code and Codex): one short instruction loaded at the start of every session — tag code-change work with its intent, and record lessons in the project docs or NKN. Skills load only when used; this reaches every session.
- **Orchestrate nudge** (`hooks/orchestrate-nudge.mjs`, UserPromptSubmit hook for Claude Code and Codex): when a prompt looks like engineering work, it adds one line of context telling the agent to start with the `orchestrate` skill. Engineering work here means a GitHub issue, or verbs like fix, implement, refactor or review, in English or Spanish. The nudge is skipped for questions, slash commands and prompts that already name a skill. It never blocks the prompt and keeps no state. OpenCode gets the same instruction on every request from `hooks/opencode/orchestrate-plugin.mjs`.
- **Evals** (`evals/run.mjs`): runs reference tasks through `claude`, `codex` or `opencode` in throwaway worktrees and scores each with verify plus the task's own acceptance check. `evals/tasks.json` holds reference tasks for this repo (run them before and after a harness change and compare pass rate and tokens); `evals/tasks.example.json` shows the format for your own projects.

Run the toolbox tests with `node --test tests/*.test.mjs`. They need no API keys or agent CLIs. They cover the guard, report guard, verify, installer (into a temporary HOME for each agent), hook wiring for each agent, skill structure, each skill's bundled scripts, and manifest versions. `evals/run.mjs` is the opt-in tier: it drives the real agents and costs tokens. See [docs/DEVELOP.md](docs/DEVELOP.md).

**Performance.** `node bench/run.mjs` measures two things: the context the toolbox adds per session, per prompt and per skill use (in estimated tokens), and each hook's wall time. `tests/bench.test.mjs` fails if the context grows past `bench/baseline.json`. `node bench/run.mjs --evals` summarizes live agent runs (time, tokens and cost per toolbox commit). Each run writes a report for human review, `bench/results/BENCH-<version>-RESULT.md`, with a score and grade for every skill and hook. How to use it and add scenarios: [bench/README.md](bench/README.md).

---

## Requirements

- [Claude Code](https://claude.ai/code) CLI installed
- [GitHub CLI](https://cli.github.com) (`gh`) authenticated for the repo (issues are read and created with it)
- A GitHub personal access token (for the GitHub MCP server)

---

## Installation

### MCP runtime

This repository ships two self-contained Node.js workspaces:

- `tools/learn-tool/` for NKN access.
- `tools/analytics-tool/` for the analytics database: real token usage collected from transcripts, plus the analytics-needs CLI.

`tools/learn-tool/` hosts the unified MCP server (NKN tools only) and `tools/analytics-tool/` keeps the analytics service, token collector, and CLI isolated. The MCP server is meant to be started as a local process through `pnpm`, not from a GitHub URL.

```bash
cd tools/learn-tool && pnpm install
```

`tools/analytics-tool/` has no dependencies; it needs Node.js 22.5+ for the built-in `node:sqlite`.

Supported clients can load the unified ai-toolbox MCP from their user config so agents can call `mcp__ai__toolbox__nkn_recall`, `mcp__ai__toolbox__nkn_learn`, `mcp__ai__toolbox__nkn_update`, and `mcp__ai__toolbox__nkn_delete` directly. The SQLite databases stay at `~/.ai-toolbox/nkn.db` and `~/.ai-toolbox/analytics.db` by default, or you can override them with `AI_TOOLBOX_NKN_DB_PATH` and `AI_TOOLBOX_ANALYTICS_DB_PATH`.

Important:
- MCP server entries must point to a local checked-out copy of this repository.
- Do not use a GitHub URL like `https://github.com/Matisantillan11/ai-toolbox/tools/learn-tool` in client config.
- Prefer an absolute filesystem path when configuring a client manually.

### Using learn-tool

Install dependencies once:

```bash
cd tools/learn-tool && pnpm install
```

Run the local validation commands:

```bash
cd tools/learn-tool && pnpm run check
cd tools/learn-tool && pnpm test
```

Initialize the SQLite database manually if needed:

```bash
node tools/learn-tool/src/cli/nkn.js init
```

Query past learnings from the CLI:

```bash
node tools/learn-tool/src/cli/nkn.js query --term "auth flow"
```

Persist a learning from the CLI:

```bash
node tools/learn-tool/src/cli/nkn.js log \
  --project "ai-toolbox" \
  --topic "Architecture" \
  --decision "Use the learn-tool MCP for NKN access" \
  --reasoning "Centralizes memory access for all agents"
```

Update an existing learning from the CLI:

```bash
node tools/learn-tool/src/cli/nkn.js update \
  --id 1 \
  --decision "Use the ai-toolbox NKN MCP for memory access"
```

Delete an existing learning from the CLI:

```bash
node tools/learn-tool/src/cli/nkn.js delete --id 1
```

Start the MCP server through the package script:

```bash
cd tools/learn-tool && pnpm run mcp:start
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
cd tools/analytics-tool && pnpm run check
cd tools/analytics-tool && pnpm test
```

Initialize the SQLite database manually if needed:

```bash
node tools/analytics-tool/src/cli/analytics-needs.js init
```

Trace analytics information from the CLI:

```bash
node tools/analytics-tool/src/cli/analytics-needs.js trace \
  --project "analytics-app" \
  --area "Dashboard" \
  --trace "Track onboarding funnel events" \
  --details "We need event coverage for signup, onboarding, and first report creation." \
  --priority "high"
```

If you want to configure the ai-toolbox MCP manually, first make sure this repository exists locally on disk and `tools/learn-tool/` has its dependencies installed. Then add the server to the relevant user config:

Claude-style JSON:

```json
{
  "mcpServers": {
    "ai__toolbox": {
      "command": "pnpm",
      "args": [
        "--dir",
        "/Users/matisantillandev/Desktop/Projects/ai-toolbox/tools/learn-tool",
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
        "/Users/matisantillandev/Desktop/Projects/ai-toolbox/tools/learn-tool",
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
args = ["--dir", "/Users/matisantillandev/Desktop/Projects/ai-toolbox/tools/learn-tool", "--silent", "run", "mcp:start"]
```

Notes:
- Replace the path above with the real absolute path on your machine.
- Avoid `~` in config paths or command arguments; many runners do not expand it reliably.
- The value for `--dir` must be a local directory containing `tools/learn-tool/package.json`.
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

### Option 3 — Installer for Claude Code, Codex and OpenCode

Run it from the root of the project where you want project-local assets. It needs `git`, Node.js 22.5+ and `pnpm` (no Python). `install.sh` only keeps a checkout in `~/.ai-toolbox/repo` up to date and hands off to `scripts/install.mjs`, which does the rest:
- installs `tools/learn-tool` dependencies and initializes the NKN and analytics databases
- adds the `ai__toolbox` MCP server to each selected agent's config: `~/.claude.json`, `~/.codex/config.toml` (a marked block, replaced in place on reinstall), `~/.config/opencode/opencode.json`
- installs the selected agents' assets (below)

```bash
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh)                 # asks which agents
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh) --targets all
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh) --targets opencode --global-opencode
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh) --targets codex --codex-plugin
bash <(curl -s https://raw.githubusercontent.com/Matisantillan11/ai-toolbox/main/install.sh) --targets opencode,codex --force-clean
```

From a local checkout, run `node scripts/install.mjs --help` for every option (`--project <dir>`, `--skip-mcp`, …).

Target behavior:
- `claude`: adds the ai-toolbox marketplace and installs the plugin, which loads `skills/` and `hooks/hooks.json` straight from the repo
- `codex`: copies the skills into `.agents/skills/`, or with `--codex-plugin` builds a local marketplace in `~/.ai-toolbox/codex-marketplace` and runs `codex plugin add`
- `opencode`: copies the skills into `.opencode/skills/` (or `~/.config/opencode` with `--global-opencode`) and the guard and analytics plugins from `hooks/opencode/` into `plugins/`

Copied skills keep only the front matter keys the agent reads (`scripts/providers.mjs` lists them per agent). Bundled `references/` and `scripts/` are copied along.

Important:
- The toolbox ships skills and tools only, no agents. Installs remove the sub-agents earlier versions installed.
- `--force-clean` removes only AI Toolbox-managed assets for the selected targets before reinstalling.
- Antigravity is no longer supported. Every install removes what earlier versions put there: the toolbox's knowledge items in `.gemini/antigravity/knowledge/`, its workflow wrappers in `.agents/workflows/`, and the `ai__toolbox` entry in `~/.gemini/antigravity/mcp_config.json`. Your own files there are kept.
- Nothing pins a model or effort, so you choose them per task.

---

### Verify the setup

Open Claude Code in any project and run:

```
/init-project
```

If the skill runs and produces an `AGENTS.md` and a `CLAUDE.md`, the plugin is working.

---

## Usage

### Skills

All skills accept optional arguments. Run without arguments and the skill will ask for what it needs.

```bash
# Write or update the agent docs (AGENTS, CLAUDE, FOUNDATIONS, DESIGN, SEO, ACCESSIBILITY, SECURITY)
/init-project
/init-project --kind backend   # blank project: no package.json yet

# Audit for WCAG AA compliance (default)
/a11y-auditor

# Audit for WCAG AAA compliance
/a11y-auditor --level AAA

# Propose a change from a GitHub issue or a description
/propose --issue 42
/propose --description "Allow users to export reports as PDF"

# Implement an approved change, then archive it once verified
/apply export-reports-pdf
/sync export-reports-pdf

# Document the project's design system
/design-expert

# Audit or plan Storybook documentation
/design-system-docs

# Full design system setup (design-expert + design-system-docs + propose)
/design-system-setup

# Deliver a change end to end (ends at an uncommitted, verified diff)
/orchestrate Add email validation to the signup form

# Verify the current uncommitted changes deterministically
node skills/verify-task/scripts/verify.mjs
```

### Natural language

Describe the task; the skill descriptions tell Claude which one fits.

```
"I want to plan the user notification system"      # orchestrate → explore → impact → propose
"Set up the design system for this project"        # design-system-setup
"Implement issue #42 and leave it verified"       # orchestrate
```

---

## Project structure

Two kinds of things ship: **skills** (prompts plus the deterministic scripts they run) and **tools** (local Node programs the skills and hooks call). Hooks connect them to each agent.

```
ai-toolbox/
├── skills/<name>/
│   ├── SKILL.md                 # Goal, when to use it, what done means (kept short, size-budgeted)
│   ├── references/*.md          # Detail loaded only when the skill needs it
│   ├── scripts/*.mjs            # Deterministic checks: zero-dependency, exit codes, --json
│   └── agents/openai.yaml       # Codex display metadata
├── hooks/
│   ├── guard-core.mjs           # Guard rules shared by every agent
│   ├── guard.mjs                # PreToolUse adapter (Claude Code, Codex)
│   ├── report-guard.mjs         # Stop hook: final report + verify ran on the final diff
│   ├── session-start.mjs        # Session context, one source for every agent
│   ├── orchestrate-nudge.mjs    # UserPromptSubmit: engineering prompts start with orchestrate
│   ├── token-collector.mjs      # Token usage from Claude Code transcripts
│   ├── hooks.json               # Claude Code wiring
│   ├── codex-hooks.json         # Codex wiring
│   └── opencode/                # OpenCode plugins (guard, analytics, orchestrate context) over the same core
├── tools/
│   ├── learn-tool/              # NKN memory: MCP server + CLI
│   ├── analytics-tool/          # Token usage database + collector
│   └── analytics-dashboard/     # Next.js dashboard over the analytics database
├── scripts/
│   ├── providers.mjs            # Everything that differs per agent, in one table
│   └── install.mjs              # Installer (install.sh bootstraps it)
├── tests/                       # Deterministic tier: node --test tests/*.test.mjs
├── evals/                       # Opt-in tier: real agents on reference tasks
├── bench/                       # Time and token benchmark (run.mjs), baseline.json, results/BENCH-<version>-RESULT.md
├── .claude-plugin/ .codex-plugin/ .agents/plugins/   # Plugin and marketplace manifests (one version)
└── docs/DEVELOP.md              # How to add a skill, a check or an agent
```

---

## Adding a new skill

Create `skills/<name>/SKILL.md` (front matter `name` matching the folder, `description` saying when to use it) and `skills/<name>/agents/openai.yaml`. Anything a script can decide goes in `scripts/`, with a test in `tests/skill-<name>.test.mjs`. Long detail goes in `references/`. `tests/toolbox.test.mjs` checks the structure. The full checklist is in [docs/DEVELOP.md](docs/DEVELOP.md).

---

## MCP servers

| Server | Type | Purpose |
|---|---|---|
| `nkn` | stdio | Local SQLite-backed project memory for recall and user-confirmed learn operations |
| `github` | HTTP | GitHub repository operations via the Copilot MCP endpoint |

The MCP configuration is automatically picked up by Claude Code as a project-scoped config. Tokens are read from environment variables — never committed to the repo.
