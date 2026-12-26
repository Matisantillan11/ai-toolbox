# Benchmark results — ai-toolbox 3.0.0

> For human review first. Read the summary, then the tables. Scores are relative guides for where to spend effort, not pass/fail. The pass/fail gate is the token budget in `tests/bench.test.mjs`.

| Run | |
|---|---|
| Toolbox commit | `a056e4e-dirty` |
| Machine | darwin-arm64 Apple M5 Pro, Node v24.21.0 |
| Hook samples | 15 per scenario |
| Compared with | baseline from `a056e4e-dirty` |

## Summary

- **Skills score 78/100 (B)** on average. Start with the lowest: `component-scout` (41, D), `orchestrate` (59, D), `plan-expert` (68, C).
- **Hooks score 98/100 (A)**. Bare `node` startup takes 26.9 ms; the slowest hook adds 14.4 ms (report-guard (code-change turn)) on top of it.
- **Every session pays 1139 tokens** before any work: the skill listing (980) and the session context (159). Each engineering prompt adds 90 for the orchestrate nudge.

## Skills: token usage and score

Tokens are estimates (about 4 characters per token). *Listing* is paid in every session, *SKILL.md* each time the skill is used, and *references* only when the skill opens them. *Δ* is the change in SKILL.md tokens against the baseline.

| Skill | Listing | SKILL.md | References | Δ SKILL.md | Script | Load | Session | Score | Grade |
|---|---:|---:|---:|---:|:---:|---:|---:|---:|:---:|
| `component-scout` | 132 | 1577 | 0 | = | no | 47 | 57 | **41** | D |
| `orchestrate` | 67 | 1169 | 267 | = | no | 65 | 88 | **59** | D |
| `plan-expert` | 76 | 681 | 0 | = | no | 87 | 83 | **68** | C |
| `design-system-setup` | 74 | 399 | 0 | = | no | 100 | 84 | **75** | B |
| `feature-discovery` | 55 | 478 | 0 | = | no | 96 | 93 | **76** | B |
| `design-expert` | 118 | 953 | 2465 | = | yes | 75 | 64 | **77** | B |
| `code-review` | 45 | 360 | 0 | = | no | 100 | 98 | **79** | B |
| `create-issue` | 36 | 278 | 0 | = | no | 100 | 100 | **80** | B |
| `a11y-auditor` | 82 | 897 | 1556 | = | yes | 78 | 81 | **83** | B |
| `design-system-docs` | 113 | 535 | 4756 | = | yes | 94 | 66 | **87** | B |
| `security-auditor` | 73 | 749 | 380 | = | yes | 84 | 85 | **88** | B |
| `verify-task` | 55 | 434 | 0 | = | yes | 98 | 93 | **97** | A |
| `init-project` | 54 | 416 | 0 | = | yes | 99 | 94 | **98** | A |

## Hooks: performance and score

Wall time as the agent spawns each hook. *Overhead* is the median minus bare `node` startup, which is the toolbox's own cost. Timing depends on the machine, so compare runs from the same one.

| Hook | Median ms | p95 ms | Overhead ms | Score | Grade |
|---|---:|---:|---:|---:|:---:|
| _node startup (reference)_ | 26.9 | 28.9 | - | - | - |
| session-start | 29.9 | 31.5 | 3 | **100** | A |
| orchestrate-nudge (engineering prompt) | 34.5 | 36.8 | 7.6 | **97** | A |
| orchestrate-nudge (question) | 32.8 | 36.6 | 5.9 | **99** | A |
| guard (allowed command) | 29.4 | 32.5 | 2.5 | **100** | A |
| guard (blocked command) | 30.9 | 32.8 | 4 | **100** | A |
| report-guard (code-change turn) | 41.3 | 47 | 14.4 | **90** | A |
| token-collector (Stop) | 32.3 | 38.1 | 5.4 | **100** | A |

## Live agent runs

No live runs recorded yet. Run `node evals/run.mjs --project . --tasks evals/tasks.json --runtime claude` (paid), then rerun the benchmark to include time, tokens and cost per run here.

## How the scores are computed

- **Skill score** = 50% *Load* + 30% *Session* + 20% *Script*. Each part scores 0 to 100:
  - *Load* is 100 at ≤400 SKILL.md tokens and 0 at 2625 (the 10,500-byte size budget).
  - *Session* is 100 at ≤40 listing tokens and 0 at 256 (the 1,024-character description limit).
  - *Script* is 100 when the skill decides through a script instead of the model.
- **Hook score** is 100 at ≤5 ms overhead and 0 at 100 ms.
- **Grades:** A ≥90, B ≥75, C ≥60, D ≥40, F below 40.

Regenerate with `node bench/run.mjs`. Accept new token numbers as the baseline with `node bench/run.mjs --save`.
