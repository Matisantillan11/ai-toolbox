# Benchmark results — ai-toolbox 4.1.0

> For human review first. Read the summary, then the tables. Scores are relative guides for where to spend effort, not pass/fail. The pass/fail gate is the token budget in `tests/bench.test.mjs`.

| Run | |
|---|---|
| Toolbox commit | `c4a71c3-dirty` |
| Machine | darwin-arm64 Apple M5 Pro, Node v24.21.0 |
| Hook samples | 15 per scenario |
| Compared with | baseline from `9fb4ba4-dirty` |

## Summary

- **Skills score 98/100 (A)** on average. Start with the lowest: `verify-task` (93, A), `orchestrate` (93, A), `unslop` (94, A).
- **Hooks score 98/100 (A)**. Bare `node` startup takes 26.2 ms; the slowest hook adds 14.4 ms (report-guard (code-change turn)) on top of it.
- **Every session pays 717 tokens** before any work: the skill listing (648) and the session context (69). Each engineering prompt adds 43 for the orchestrate nudge.
- **With vs without the toolbox** (claude @ eada076, 11 shared tasks): passed 11/11 vs 11/11, median cost USD 0.83 vs 0.69, median 1.11 vs 0.88 min.

## Skills: token usage and score

Tokens are estimates (about 4 characters per token). *Listing* is paid in every session, *SKILL.md* each time the skill is used, and *references* only when the skill opens them. *Δ* is the change in SKILL.md tokens against the baseline.

| Skill | Listing | SKILL.md | References | Δ SKILL.md | Script | Load | Session | Score | Grade |
|---|---:|---:|---:|---:|:---:|---:|---:|---:|:---:|
| `verify-task` | 41 | 739 | 0 | = | yes | 85 | 100 | **93** | A |
| `orchestrate` | 38 | 706 | 267 | = | yes | 86 | 100 | **93** | A |
| `unslop` | 34 | 697 | 0 | = | yes | 87 | 100 | **94** | A |
| `nextjs-best-practices` | 34 | 635 | 1836 | = | yes | 89 | 100 | **95** | A |
| `nodejs-best-practices` | 41 | 611 | 1902 | = | yes | 91 | 100 | **96** | A |
| `impact` | 35 | 608 | 0 | = | yes | 91 | 100 | **96** | A |
| `propose` | 39 | 593 | 690 | = | yes | 91 | 100 | **96** | A |
| `design-expert` | 25 | 579 | 2465 | = | yes | 92 | 100 | **96** | A |
| `a11y-auditor` | 28 | 503 | 1556 | = | yes | 95 | 100 | **98** | A |
| `security-auditor` | 28 | 458 | 380 | = | yes | 97 | 100 | **99** | A |
| `design-system-docs` | 28 | 450 | 4756 | = | yes | 98 | 100 | **99** | A |
| `design-system-setup` | 27 | 417 | 0 | = | yes | 99 | 100 | **100** | A |
| `component-scout` | 28 | 409 | 802 | = | yes | 100 | 100 | **100** | A |
| `frontend-craft` | 32 | 396 | 2473 | = | yes | 100 | 100 | **100** | A |
| `apply` | 33 | 393 | 0 | = | yes | 100 | 100 | **100** | A |
| `init-project` | 37 | 377 | 0 | = | yes | 100 | 100 | **100** | A |
| `tech-debt-auditor` | 36 | 340 | 884 | new | yes | 100 | 100 | **100** | A |
| `create-issue` | 24 | 331 | 0 | = | yes | 100 | 100 | **100** | A |
| `sync` | 33 | 317 | 0 | = | yes | 100 | 100 | **100** | A |
| `explore` | 27 | 311 | 0 | = | yes | 100 | 100 | **100** | A |

## Hooks: performance and score

Wall time as the agent spawns each hook. *Overhead* is the median minus bare `node` startup, which is the toolbox's own cost. Timing depends on the machine, so compare runs from the same one.

| Hook | Median ms | p95 ms | Overhead ms | Score | Grade |
|---|---:|---:|---:|---:|:---:|
| _node startup (reference)_ | 26.2 | 28.7 | - | - | - |
| session-start | 29.4 | 31 | 3.2 | **100** | A |
| orchestrate-nudge (engineering prompt) | 33.5 | 35.1 | 7.3 | **98** | A |
| orchestrate-nudge (question) | 32.2 | 34.1 | 6 | **99** | A |
| guard (allowed command) | 29.5 | 31 | 3.3 | **100** | A |
| guard (blocked command) | 29 | 30.8 | 2.8 | **100** | A |
| report-guard (code-change turn) | 40.6 | 43.5 | 14.4 | **90** | A |
| token-collector (Stop) | 30.3 | 31.8 | 4.1 | **100** | A |

## Live agent runs

From `evals/run.mjs` (paid runs). Token counts follow each provider's own rules, so compare a runtime with itself across commits.

| Runtime @ commit | Variant | Runs | Passed | Median min | Median tokens | Median output | Median cost USD |
|---|---|---:|---:|---:|---:|---:|---:|
| claude @ 1a08685-dirty | toolbox | 19 | 16 | 0.93 | 807021 | 4792 | 0.81 |
| claude @ 1a08685-dirty | without toolbox | 15 | 12 | 0.63 | 583338 | 2671 | 0.67 |
| claude @ eada076 | toolbox | 11 | 11 | 1.11 | 899435 | 4790 | 0.83 |
| claude @ eada076 | without toolbox | 11 | 11 | 0.88 | 582742 | 3841 | 0.69 |

### With vs without the toolbox

11 tasks both variants ran: the toolbox at claude @ eada076, the control from eada076. The control runs the same agent on the same task with the toolbox plugin disabled and a prompt that doesn't name it. *Δ* is toolbox minus control.

**How to read it.** The toolbox always adds steps on top of the agent, so cost and time usually go up. The question this table answers is whether that buys anything: **Passed** is the value, cost and time are its price. Tasks both variants pass catch regressions but can't show value; the toolbox earns its cost on tasks the agent alone gets wrong.

| Metric | With toolbox | Without | Δ |
|---|---:|---:|---:|
| Passed | 11/11 | 11/11 | 0 (0%) |
| Median minutes | 1.11 | 0.88 | +0.23 (+26%) |
| Median tokens | 899435 | 582742 | +316693 (+54%) |
| Median output tokens | 4790 | 3841 | +949 (+25%) |
| Median cost USD | 0.83 | 0.69 | +0.14 (+20%) |
| Context paid every session (est. tokens) | 717 | 0 | +717 |

## How the scores are computed

- **Skill score** = 50% *Load* + 30% *Session* + 20% *Script*. Each part scores 0 to 100:
  - *Load* is 100 at ≤400 SKILL.md tokens and 0 at 2625 (the 10,500-byte size budget).
  - *Session* is 100 at ≤40 listing tokens and 0 at 256 (the 1,024-character description limit).
  - *Script* is 100 when the skill decides through a script instead of the model.
- **Hook score** is 100 at ≤5 ms overhead and 0 at 100 ms.
- **Grades:** A ≥90, B ≥75, C ≥60, D ≥40, F below 40.

Regenerate with `node bench/run.mjs`. Accept new token numbers as the baseline with `node bench/run.mjs --save`.
