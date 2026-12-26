# Benchmark results — ai-toolbox 3.0.0

> For human review first. Read the summary, then the tables. Scores are relative guides for where to spend effort, not pass/fail. The pass/fail gate is the token budget in `tests/bench.test.mjs`.

| Run | |
|---|---|
| Toolbox commit | `1a08685-dirty` |
| Machine | darwin-arm64 Apple M5 Pro, Node v24.21.0 |
| Hook samples | 15 per scenario |
| Compared with | baseline from `1a08685-dirty` |

## Summary

- **Skills score 99/100 (A)** on average. Start with the lowest: `orchestrate` (96, A), `design-expert` (96, A), `feature-discovery` (97, A).
- **Hooks score 99/100 (A)**. Bare `node` startup takes 17.8 ms; the slowest hook adds 9.9 ms (report-guard (code-change turn)) on top of it.
- **Every session pays 400 tokens** before any work: the skill listing (331) and the session context (69). Each engineering prompt adds 43 for the orchestrate nudge.
- **With vs without the toolbox** (claude @ 1a08685-dirty, 11 shared tasks): passed 11/11 vs 8/11, median cost USD 0.8 vs 0.73, median 0.91 vs 0.84 min.

## Skills: token usage and score

Tokens are estimates (about 4 characters per token). *Listing* is paid in every session, *SKILL.md* each time the skill is used, and *references* only when the skill opens them. *Δ* is the change in SKILL.md tokens against the baseline.

| Skill | Listing | SKILL.md | References | Δ SKILL.md | Script | Load | Session | Score | Grade |
|---|---:|---:|---:|---:|:---:|---:|---:|---:|:---:|
| `orchestrate` | 29 | 593 | 267 | = | yes | 91 | 100 | **96** | A |
| `design-expert` | 25 | 579 | 2465 | = | yes | 92 | 100 | **96** | A |
| `feature-discovery` | 35 | 536 | 0 | = | yes | 94 | 100 | **97** | A |
| `a11y-auditor` | 28 | 503 | 1556 | = | yes | 95 | 100 | **98** | A |
| `verify-task` | 27 | 465 | 0 | = | yes | 97 | 100 | **99** | A |
| `security-auditor` | 28 | 458 | 380 | = | yes | 97 | 100 | **99** | A |
| `design-system-docs` | 28 | 450 | 4756 | = | yes | 98 | 100 | **99** | A |
| `init-project` | 22 | 413 | 0 | = | yes | 99 | 100 | **100** | A |
| `component-scout` | 28 | 409 | 802 | = | yes | 100 | 100 | **100** | A |
| `design-system-setup` | 24 | 399 | 0 | = | yes | 100 | 100 | **100** | A |
| `plan-expert` | 33 | 365 | 0 | = | yes | 100 | 100 | **100** | A |
| `create-issue` | 24 | 331 | 0 | = | yes | 100 | 100 | **100** | A |

## Hooks: performance and score

Wall time as the agent spawns each hook. *Overhead* is the median minus bare `node` startup, which is the toolbox's own cost. Timing depends on the machine, so compare runs from the same one.

| Hook | Median ms | p95 ms | Overhead ms | Score | Grade |
|---|---:|---:|---:|---:|:---:|
| _node startup (reference)_ | 17.8 | 20.3 | - | - | - |
| session-start | 19.4 | 22.3 | 1.6 | **100** | A |
| orchestrate-nudge (engineering prompt) | 22.7 | 25.1 | 4.9 | **100** | A |
| orchestrate-nudge (question) | 22.4 | 24.2 | 4.6 | **100** | A |
| guard (allowed command) | 19.7 | 21.8 | 1.9 | **100** | A |
| guard (blocked command) | 19.4 | 21.2 | 1.6 | **100** | A |
| report-guard (code-change turn) | 27.7 | 29.1 | 9.9 | **95** | A |
| token-collector (Stop) | 20.6 | 23.2 | 2.8 | **100** | A |

## Live agent runs

From `evals/run.mjs` (paid runs). Token counts follow each provider's own rules, so compare a runtime with itself across commits.

| Runtime @ commit | Variant | Runs | Passed | Median min | Median tokens | Median output | Median cost USD |
|---|---|---:|---:|---:|---:|---:|---:|
| claude @ 1a08685-dirty | toolbox | 19 | 16 | 0.93 | 807021 | 4792 | 0.81 |
| claude @ 1a08685-dirty | without toolbox | 15 | 12 | 0.63 | 583338 | 2671 | 0.67 |

### With vs without the toolbox

11 tasks both variants ran: the toolbox at claude @ 1a08685-dirty, the control from 1a08685-dirty. The control runs the same agent on the same task with the toolbox plugin disabled and a prompt that doesn't name it. *Δ* is toolbox minus control.

**How to read it.** The toolbox always adds steps on top of the agent, so cost and time usually go up. The question this table answers is whether that buys anything: **Passed** is the value, cost and time are its price. Tasks both variants pass catch regressions but can't show value; the toolbox earns its cost on tasks the agent alone gets wrong.

| Metric | With toolbox | Without | Δ |
|---|---:|---:|---:|
| Passed | 11/11 | 8/11 | +0.27 (+37%) |
| Median minutes | 0.91 | 0.84 | +0.07 (+8%) |
| Median tokens | 807021 | 590033 | +216988 (+37%) |
| Median output tokens | 4641 | 4061 | +580 (+14%) |
| Median cost USD | 0.8 | 0.73 | +0.07 (+10%) |
| Context paid every session (est. tokens) | 400 | 0 | +400 |

## How the scores are computed

- **Skill score** = 50% *Load* + 30% *Session* + 20% *Script*. Each part scores 0 to 100:
  - *Load* is 100 at ≤400 SKILL.md tokens and 0 at 2625 (the 10,500-byte size budget).
  - *Session* is 100 at ≤40 listing tokens and 0 at 256 (the 1,024-character description limit).
  - *Script* is 100 when the skill decides through a script instead of the model.
- **Hook score** is 100 at ≤5 ms overhead and 0 at 100 ms.
- **Grades:** A ≥90, B ≥75, C ≥60, D ≥40, F below 40.

Regenerate with `node bench/run.mjs`. Accept new token numbers as the baseline with `node bench/run.mjs --save`.
