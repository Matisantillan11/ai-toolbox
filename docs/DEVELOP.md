# Developing the toolbox

The toolbox ships **skills** and **tools**, never fixed sub-agent roles. One source serves Claude Code, Codex and OpenCode. Anything code can decide is decided by code and tested.

## Principles

1. **One source, adapted at the edges.** `skills/` and `hooks/*.mjs` are written once. Per-agent differences (front matter keys, hook wiring, install locations, MCP config format) live in `scripts/providers.mjs`. The installer applies them at install time. Claude Code and Codex plugins read the repo directly, so there is no build output to keep in sync.
2. **Deterministic before judgement.** If a rule can be checked by a script, it lives in `skills/<name>/scripts/` with exit codes, and the skill quotes the script's output instead of re-deriving it. The model judges only what a script can't. Examples: `verify.mjs` decides pass/fail, `a11y-scan.mjs` finds static WCAG violations, `secret-scan.mjs` and `dep-audit.mjs` cover secrets and dependencies, `validate-design-md.mjs` checks DESIGN.md, `storybook-audit.mjs` scores the Storybook baseline, `inventory.mjs` lists UI components for component-scout, `change.mjs` places and checks change folders and lists their open tasks, `related.mjs` gives explore the specs, changes and code that mention a request, `debt-scan.mjs` and `debt-score.mjs` collect tech-debt evidence and score the audit, `impact.mjs` turns the impact ratings and touched paths into a tier, `sync.mjs` merges delta specs into the living specs and archives the change, `context.mjs` gives orchestrate the repo state and the branch decision, `issue.mjs` gates issue filing, `stage.mjs` picks the next design-system step, `detect.mjs` scans a project and its workspace packages, `docs-plan.mjs` places the agent docs per app, `docs-check.mjs` gates them, `versions.mjs` resolves installed or latest versions for FOUNDATIONS.md, `extract-tokens.mjs` extracts design tokens with their source lines, `a11y-context.mjs` picks the checklist and computes token contrast, `sink-scan.mjs` flags dangerous APIs in the diff, `ui-scan.mjs` flags generic design tells, overload and trust gaps in UI source, `criteria.mjs` lists the change's acceptance criteria and task progress.
3. **Guarantees in hooks, not prompts.**
   - The guard blocks unsafe commands.
   - The UserPromptSubmit nudge (`hooks/orchestrate-nudge.mjs`) starts engineering prompts with `orchestrate`. OpenCode gets the same instruction from `hooks/opencode/orchestrate-plugin.mjs`.
   - The Stop hook enforces the final report.
4. **Lean skills.** A skill is loaded into every session that uses it. `SKILL.md` states the goal, when to use the skill and what "done" means; long detail goes in `references/`, read on demand.

## Skill anatomy

```
skills/<name>/
├── SKILL.md            # front matter: name (= folder), description (when to use it), optional allowed-tools / argument-hint
├── references/*.md     # optional, linked by relative path from SKILL.md
├── scripts/*.mjs       # optional, ESM, node: builtins only
└── agents/openai.yaml  # Codex display metadata; default_prompt invokes $<name>
```

Script conventions:
- Exit codes: `0` pass, `1` findings, `2` usage error or unconfigured. "Nothing checked" is never a pass.
- `--json` gives machine output.
- A heuristic carries a `// shortcut: <limit>, <when to upgrade>` comment.
- Call it from SKILL.md as `node <this skill's directory>/scripts/<file>.mjs`, so it works wherever the skill was installed.

## Test tiers

| Tier | Command | Needs | Runs |
|---|---|---|---|
| Deterministic | `node --test tests/*.test.mjs` (or `node skills/verify-task/scripts/verify.mjs`, which also runs the tools' suites) | Node 22.5+ | always, on every change |
| Evals | `node evals/run.mjs --project . --tasks evals/tasks.json --runtime claude\|codex\|opencode` | the agent CLI, tokens | before and after a harness change |

The deterministic tier covers:
- `toolbox.test.mjs`: the repository's structural rules.
  - Skill front matter schema, size budget, no personas or boosters, no git-write instructions.
  - Every `references/` and `scripts/` path a skill mentions exists.
  - Bundled scripts are zero-dependency, and the Codex metadata is valid.
  - All manifests carry one version.
  - Each agent's hook wiring is correct.
  - Local links in the docs resolve.
  - There is no Python.
- `install.test.mjs`: the installer for every agent, run into a temporary HOME and project.
  - MCP config merging.
  - The idempotent Codex TOML block.
  - The OpenCode plugins.
  - Antigravity cleanup.
- `orchestrate-nudge.test.mjs`: which prompts get the orchestrate nudge, and the output shape that Claude Code and Codex both parse.
- `skill-<name>.test.mjs`: each bundled script against fixtures.
- `guard`, `report-guard`, `verify`, `evals`, `opencode-analytics-core`: hooks and runners.

## Performance: time and tokens

Usage and how to add scenarios: [bench/README.md](../bench/README.md).

`bench/run.mjs` measures what the toolbox itself costs an agent. There are two kinds of numbers.

**Deterministic tier.** Free, and it runs in the test suite.

| Measure | What it is | Gate |
|---|---|---|
| Context footprint | Estimated tokens the toolbox adds per session (session context + skill listing), per engineering prompt (the nudge) and per skill use (`SKILL.md`, plus `references/` when read) | `tests/bench.test.mjs` fails when any entry grows past `bench/baseline.json` |
| Hook wall time | Median and p95 ms for each hook, spawned as the agent spawns it, next to bare `node` startup so the toolbox's own share is visible | reported only: machine-dependent |

```bash
node bench/run.mjs            # current numbers with deltas against the baseline
node bench/run.mjs --save     # accept them as the new baseline (commit it with the change)
```

A footprint regression is either shrunk or accepted on purpose with `--save`, so the baseline diff shows every token budget change in review.

Every run also writes `bench/results/BENCH-<version>-RESULT.md`, where the version comes from `.claude-plugin/plugin.json`. It is written for a person to review first:
- a short summary
- a table of each skill's token usage (listing, SKILL.md, references) with a 0–100 score and a grade
- a table of each hook's time and overhead with its score
- live eval runs, when there are any
- how the scores are computed

The lowest scores come first, because those are the places to improve.

**Live tier.** Paid. `evals/run.mjs` records, for each run:
- wall time
- the tokens the agent reports itself (Claude Code `--output-format json`, Codex `--json`, OpenCode `--format json`)
- cost, when reported
- the toolbox commit

```bash
node evals/run.mjs --project . --tasks evals/tasks.json --runtime claude   # before and after a change
node bench/run.mjs --evals                                                 # pass rate, median minutes and tokens per runtime @ commit
```

Each provider counts tokens differently (OpenAI's input includes cached tokens, Anthropic's doesn't). Compare one runtime across toolbox commits, not runtimes against each other. A commit marked `-dirty` had uncommitted changes when it ran.

## Adding a skill

1. Create `skills/<name>/SKILL.md` and `agents/openai.yaml` (copy a sibling's).
2. Move every rule a script can decide into `scripts/` and add `tests/skill-<name>.test.mjs`.
3. If `orchestrate` should route to it, mention it in `skills/orchestrate/SKILL.md`.
4. Run `node --test tests/*.test.mjs`. The token budget test fails for the new skill until you check its row in `node bench/run.mjs` and accept it with `node bench/run.mjs --save` (see [bench/README.md](../bench/README.md#adding-scenarios)).

## Adding an agent

1. Add an entry to `PROVIDERS` in `scripts/providers.mjs`. It covers front matter keys, install locations, MCP config format, and hook wiring or plugins.
2. Add its install branch to `INSTALLERS` in `scripts/install.mjs`. If its MCP config format is new, add it to `configureMcp` as well.
3. Wire `session-start`, `orchestrate-nudge`, `guard` and `report-guard`, or their plugin equivalents.
4. Add its tool names to `skills/orchestrate/references/agent-tools.md`.
5. The per-provider tests in `install.test.mjs` and `toolbox.test.mjs` pick up the new entry from the table. Add a fixture for anything new.

## Releasing

Bump `version` in `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json` and both places in `.claude-plugin/marketplace.json`. The versions test fails until all of them agree.
