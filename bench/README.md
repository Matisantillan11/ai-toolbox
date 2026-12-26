# Benchmark

`bench/run.mjs` measures what the toolbox costs an agent in **time** and **tokens**, so changes can be checked to make it cheaper and faster, not slower.

| What | Measured how | Cost | Gate |
|---|---|---|---|
| Context footprint | Estimated tokens the toolbox adds to the model context: per session, per engineering prompt and per skill use | free | `tests/bench.test.mjs` fails when any entry grows past `baseline.json` |
| Hook time | Wall time of each hook, spawned the way the agent spawns it, next to bare `node` startup | free | reported only (depends on the machine) |
| Live agent runs | Wall time, tokens and cost that Claude Code, Codex or OpenCode report for real tasks (`evals/run.mjs`) | paid | reported only |

## Using it

### Measure

```bash
node bench/run.mjs                 # numbers with deltas against baseline.json, and the human report
node bench/run.mjs --runs 30       # more hook samples per scenario for steadier timing (default 15)
node bench/run.mjs --json          # machine-readable output
```

Every run writes `bench/results/BENCH-<version>-RESULT.md`. `<version>` comes from `.claude-plugin/plugin.json`. Read the report first:

1. **Summary.** The average skill and hook scores, the three lowest skills, the slowest hook, and the tokens every session pays.
2. **Skills table.** Tokens per skill, with a 0–100 score and a grade. Lowest first, because those are the places to improve.
   - *Listing* is paid in every session.
   - *SKILL.md* is paid each time the skill is used.
   - *References* are paid only when the skill opens them.
3. **Hooks table.** Median and p95 time, overhead above `node` startup, and score.
4. **Live agent runs.** Shown once evals have been recorded.
5. **How the scores are computed.** The weights and thresholds are set by `SKILL_SCORING` and `HOOK_SCORING` in `run.mjs`.

### Improve something

1. Run `node bench/run.mjs` on a clean tree, so the commit in the report isn't `-dirty`, and keep the report.
2. Make the change. Typical changes:
   - Shorten a skill's description, which is paid every session.
   - Move detail from `SKILL.md` into `references/`.
   - Replace model judgement with a script.
   - Make a hook do less work.
3. Run `node bench/run.mjs` again and compare the deltas and scores.
4. If the footprint grew on purpose, accept it with `node bench/run.mjs --save` and commit `baseline.json` with the change, so the growth shows up in review. If it shrank, `--save` locks in the lower numbers, and the gate then keeps them from growing back.
5. Commit `bench/results/BENCH-<version>-RESULT.md` whenever you want a snapshot that reviewers can read.

### Measure real agent runs (paid)

```bash
node evals/run.mjs --project . --tasks evals/tasks.json --runtime claude   # also: codex, opencode
node bench/run.mjs --evals                                                 # pass rate, median minutes, tokens and cost per runtime @ commit
node bench/run.mjs                                                         # adds the same table to the report
```

How to run a before/after comparison:
- Run the same tasks with the same runtime before and after the change, on committed trees.
- Compare one runtime with itself. Providers count tokens differently (OpenAI's input includes cached tokens, Anthropic's doesn't), so runtimes can't be compared with each other.
- Results are appended to `~/.ai-toolbox/evals.jsonl`. Set `AI_TOOLBOX_HOME_DIR` to keep them elsewhere.

## Adding scenarios

### A new skill

There's no benchmark code to write for a new skill: the benchmark reads every folder in `skills/`.

1. Add the skill as usual (see [docs/DEVELOP.md](../docs/DEVELOP.md#adding-a-skill)).
2. Run `node --test tests/bench.test.mjs`. The token budget test fails with `perSkillUse.<name>.listing`, `.skill` and `.references` going from 0 to their size. That is expected, because a new skill is new context.
3. Run `node bench/run.mjs`, check the new row in the report, and slim the skill if its score is low.
4. Accept it with `node bench/run.mjs --save` and commit `baseline.json` together with the skill.

The *Script* part of the score is detected from the files. It counts when the skill has a `scripts/` folder, or when its `SKILL.md` runs a script by path (for example `scripts/verify.mjs`).

### A new hook, or a new path through an existing hook

Hooks need a timing scenario. `tests/bench.test.mjs` fails when `hooks/hooks.json` or `hooks/codex-hooks.json` runs a hook script that no scenario covers.

Add an entry to `scenarios()` in `bench/run.mjs`:

```js
{
  name: "my-hook (the case it measures)",           // the label shown in the report
  args: [hook("my-hook.mjs")],                      // spawned with the same node binary the agent uses
  input: JSON.stringify({ prompt: "fix the bug" }), // the stdin the agent sends for that event
  exit: 0,                                          // the expected exit code; a different one fails the run
},
```

Guidelines:
- **Feed the real input.** Use the JSON the agent sends for that event: `prompt` for UserPromptSubmit, `tool_name` and `tool_input` for PreToolUse, `transcript_path` for Stop. Files the hook needs, such as transcripts, go in `scratch`. It's a temporary directory that is removed after the run, and it's also used as `HOME`, so hooks never touch your real analytics database.
- **One scenario per path that costs something different.** For example, the nudge on an engineering prompt versus a question, or the guard allowing versus blocking. A cheap early exit and the full path are different numbers.
- **Run `node bench/run.mjs --save` afterwards.** That records the new scenario's timing in the baseline for reference. Timing is never gated, because it depends on the machine.

An OpenCode-only plugin (`hooks/opencode/*.mjs`) runs inside OpenCode's own process, not as a spawned script, so it has no timing scenario. Measure its effect with a live OpenCode eval instead.

### A new live task

Add an object to `evals/tasks.json`:

```json
{
  "id": "short-kebab-id",
  "prompt": "What the agent is asked to do, written as a user would ask it.",
  "base": "HEAD",
  "setup": "pnpm --dir tools/learn-tool install --frozen-lockfile --silent",
  "check": "node -e \"process.exit(require('fs').existsSync('the/expected/file') ? 0 : 1)\""
}
```

- `setup` runs in the throwaway worktree before the agent starts.
- `check` is the task's own acceptance test: exit code 0 means the task passed. It runs on top of `verify.mjs`.
- Keep `check` deterministic. It's what makes the pass rate trustworthy.
- Then run `node evals/run.mjs --task short-kebab-id --runtime claude` to try just that task.

### A new measure

Add the measure to `footprint()`, `hookTimings()` or `summarizeEvals()` in `bench/run.mjs`, show it in `renderReport()`, and cover it in `tests/bench.test.mjs`. `renderReport()` is pure, so test it against a fixed report object.

A new footprint key counts as growth from 0, so the baseline has to be re-saved deliberately.
