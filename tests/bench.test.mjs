import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import {
  estimateTokens, footprint, footprintRegressions, grade, hookTimings, linearScore, pluginVersion, renderReport, reportPath, scenarios, scoreHook, scoreSkill, summarizeEvals, compareWithControl,
} from "../bench/run.mjs"
import { parseUsage } from "../evals/run.mjs"

const BENCH = fileURLToPath(new URL("../bench/run.mjs", import.meta.url))
const baseline = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../bench/baseline.json", import.meta.url)), "utf-8"))

test("token budget: the context the toolbox adds never grows past bench/baseline.json", async () => {
  const regressions = footprintRegressions(await footprint(), baseline.footprint)
  assert.deepEqual(regressions, [], `footprint grew; shrink it or accept it with \`node bench/run.mjs --save\`:\n${JSON.stringify(regressions, null, 2)}`)
})

test("footprint covers the session, the nudge and every skill", async () => {
  const f = await footprint()
  const skills = fs.readdirSync(fileURLToPath(new URL("../skills", import.meta.url)))
  assert.deepEqual(Object.keys(f.perSkillUse).sort(), skills.sort())
  assert.ok(f.perSession.sessionContext > 0 && f.perSession.skillListing > 0 && f.perEngineeringPrompt.nudge > 0)
  assert.equal(estimateTokens("12345678"), 2)
})

test("footprintRegressions flags growth and new entries, not shrinkage", () => {
  const base = { a: 10, g: { b: 5 } }
  assert.deepEqual(footprintRegressions({ a: 9, g: { b: 5 } }, base), [])
  assert.deepEqual(footprintRegressions({ a: 11, g: { b: 5, c: 1 } }, base), [
    { key: "a", baseline: 10, current: 11 },
    { key: "g.c", baseline: 0, current: 1 },
  ])
})

test("hook timings run every scenario with the expected exit codes", () => {
  const timings = hookTimings(1)
  for (const name of ["session-start", "orchestrate-nudge (engineering prompt)", "guard (blocked command)", "report-guard (code-change turn)", "token-collector (Stop)"]) {
    assert.ok(timings[name].median > 0, name)
  }
})

test("parseUsage reads each runtime's own usage report", () => {
  const claude = JSON.stringify({ type: "result", total_cost_usd: 0.5, usage: { input_tokens: 10, cache_read_input_tokens: 100, cache_creation_input_tokens: 20, output_tokens: 7 } })
  assert.deepEqual(parseUsage("claude", claude), { input: 10, cacheRead: 100, cacheWrite: 20, output: 7, costUsd: 0.5 })

  const codex = [
    '{"type":"thread.started","thread_id":"t"}',
    '{"type":"turn.completed","usage":{"input_tokens":50,"cached_input_tokens":40,"output_tokens":5,"reasoning_output_tokens":3}}',
    '{"type":"turn.completed","usage":{"input_tokens":10,"cached_input_tokens":0,"cache_write_input_tokens":2,"output_tokens":1,"reasoning_output_tokens":0}}',
  ].join("\n")
  assert.deepEqual(parseUsage("codex", codex), { input: 60, cacheRead: 40, cacheWrite: 2, output: 9, costUsd: null })

  const step = (input, cost) => JSON.stringify({ type: "step_finish", part: { cost, tokens: { input, output: 2, reasoning: 1, cache: { read: 4, write: 0 } } } })
  assert.deepEqual(parseUsage("opencode", `${step(10, 0.1)}\n${step(5, 0.2)}\nnot json`), { input: 15, cacheRead: 8, cacheWrite: 0, output: 6, costUsd: 0.30000000000000004 })

  assert.equal(parseUsage("claude", "plain text output"), null)
  assert.equal(parseUsage("codex", claude), null, "another runtime's format is not misread")
})

test("summarizeEvals groups by runtime and toolbox commit", () => {
  const run = (toolbox, durationMs, output, verify = "pass") => ({ runtime: "claude", toolbox, verify, check: null, commitsMade: 0, durationMs, tokens: { input: 1, cacheRead: 0, cacheWrite: 0, output, costUsd: null } })
  const summary = summarizeEvals([run("aaa", 60000, 10), run("aaa", 120000, 30, "fail"), run("bbb", 30000, 5), { ...run("bbb", 30000, 5), tokens: null }])
  assert.deepEqual(summary.map((s) => [s.group, s.runs, s.passed, s.medianOutputTokens]), [["claude @ aaa", 2, 1, 30], ["claude @ bbb", 2, 2, 5]])
  assert.equal(summary[1].medianMinutes, 0.5)
  assert.equal(summary[0].medianCostUsd, null, "no cost reported")
  const priced = summarizeEvals([{ ...run("ccc", 60000, 1), tokens: { input: 1, cacheRead: 0, cacheWrite: 0, output: 1, costUsd: 0.8429705999999998 } }])
  assert.equal(priced[0].medianCostUsd, 0.84)
})

test("CLI: bad --runs and a missing evals file exit 2", () => {
  assert.equal(spawnSync("node", [BENCH, "--runs", "0"], { encoding: "utf-8" }).status, 2)
  const missing = path.join(os.tmpdir(), "ai-toolbox-no-such-evals.jsonl")
  assert.equal(spawnSync("node", [BENCH, "--evals", missing], { encoding: "utf-8" }).status, 2)
})

test("scores: linear between best and worst, clamped, graded A-F", () => {
  assert.equal(linearScore(10, 20, 120), 100)
  assert.equal(linearScore(70, 20, 120), 50)
  assert.equal(linearScore(500, 20, 120), 0)
  assert.deepEqual([95, 80, 65, 45, 10].map(grade), ["A", "B", "C", "D", "F"])
  assert.deepEqual(scoreSkill({ listing: 40, skill: 400 }, true), { load: 100, listing: 100, deterministic: 100, score: 100, grade: "A" })
  assert.deepEqual(scoreSkill({ listing: 256, skill: 2625 }, false), { load: 0, listing: 0, deterministic: 0, score: 0, grade: "F" })
  assert.deepEqual(scoreHook(30, 27.5), { overhead: 2.5, score: 100, grade: "A" })
  assert.deepEqual(scoreHook(80, 28), { overhead: 52, score: 51, grade: "D" })
})

const sample = {
  version: "9.9.9",
  toolbox: "abc1234",
  node: "v24",
  machine: "test-machine",
  runs: 3,
  footprint: {
    perSession: { sessionContext: 100, skillListing: 150 },
    perEngineeringPrompt: { nudge: 90 },
    perSkillUse: { lean: { listing: 40, skill: 300, references: 0 }, heavy: { listing: 200, skill: 2000, references: 500 } },
  },
  hooks: { "node startup (reference)": { median: 28, p95: 30, min: 27 }, guard: { median: 31, p95: 33, min: 30 }, slow: { median: 90, p95: 95, min: 85 } },
}

test("BENCH report: version in the name, summary first, every skill and hook scored, worst first", () => {
  assert.match(reportPath(pluginVersion()), new RegExp(`bench/results/BENCH-${pluginVersion().replaceAll(".", "\\.")}-RESULT\\.md$`))
  const baseline = { toolbox: "old0000", footprint: { perSkillUse: { lean: { skill: 320 } } } }
  const md = renderReport(sample, baseline, null, { scripted: (name) => name === "lean" })
  assert.match(md, /^# Benchmark results — ai-toolbox 9\.9\.9\n\n> For human review first\./)
  assert.ok(md.indexOf("## Summary") < md.indexOf("## Skills: token usage and score"), "summary comes before the tables")
  assert.match(md, /Start with the lowest: `heavy` \(\d+, [DF]\)/)
  assert.match(md, /\| `heavy` \| 200 \| 2000 \| 500 \| new \| no \|[\s\S]*\| `lean` \| 40 \| 300 \| 0 \| -20 \| yes \| 100 \| 100 \| \*\*100\*\* \| A \|/)
  assert.match(md, /\| guard \| 31 \| 33 \| 3 \| \*\*100\*\* \| A \|/)
  assert.match(md, /the slowest hook adds 62 ms \(slow\)/)
  assert.match(md, /Every session pays 250 tokens/)
  assert.match(md, /baseline from `old0000`/)
  assert.match(md, /No live runs recorded yet/)
  assert.match(md, /## How the scores are computed/)
})

test("BENCH report: live runs appear when evals exist", () => {
  const evals = [{ group: "claude @ abc1234", variant: "toolbox", runs: 2, passed: 1, medianMinutes: 3.5, medianTokens: 12000, medianOutputTokens: 900, medianCostUsd: 0.4 }]
  const md = renderReport(sample, null, evals, { scripted: () => false })
  assert.match(md, /\| claude @ abc1234 \| toolbox \| 2 \| 1 \| 3\.5 \| 12000 \| 900 \| 0\.4 \|/)
  assert.match(md, /no baseline \(first run\)/)
  assert.match(md, /No control run yet\. `node bench\/run\.mjs --control`/)
})

test("compareWithControl: latest toolbox commit against the latest control per task, on shared tasks only", () => {
  const run = (task, toolbox, variant, passed, costUsd) => ({ task, runtime: "claude", toolbox, variant, verify: passed ? "pass" : "fail", check: 0, commitsMade: 0, durationMs: 60000, tokens: { input: 0, cacheRead: 0, cacheWrite: 0, output: 1, costUsd } })
  const lines = [
    run("a", "old", "none", false, 9), // superseded by the later control run of task a
    run("a", "c1", "toolbox", false, 9),
    run("a", "c0", "none", false, 0.5),
    run("b", "c0", "none", true, 0.5),
    run("a", "c2", "toolbox", true, 1),
    run("b", "c2", "toolbox", true, 1),
    run("z", "c2", "toolbox", true, 1), // no control for z: left out
  ]
  const c = compareWithControl(lines)
  assert.equal(c.tasks, 2)
  assert.equal(c.controlFrom, "c0")
  assert.deepEqual([c.toolbox.group, c.toolbox.passed, c.toolbox.runs, c.toolbox.medianCostUsd], ["claude @ c2", 2, 2, 1])
  assert.deepEqual([c.control.passed, c.control.runs, c.control.medianCostUsd], [1, 2, 0.5])
  assert.equal(compareWithControl(lines.filter((r) => r.variant !== "none")), null)
})

test("BENCH report: the comparison table, its reading guide and the summary line", () => {
  const sum = (group, passed, min, tokens, output, cost) => ({ group, variant: "toolbox", runs: 4, passed, medianMinutes: min, medianTokens: tokens, medianOutputTokens: output, medianCostUsd: cost })
  const comparison = { toolbox: sum("claude @ abc1234", 4, 1, 1000, 500, 0.8), control: sum("claude @ control", 2, 2, 800, 1000, 1), tasks: 4, controlFrom: "c0" }
  const md = renderReport(sample, null, [comparison.toolbox], { scripted: () => false, comparison })
  assert.match(md, /\*\*With vs without the toolbox\*\* \(claude @ abc1234, 4 shared tasks\): passed 4\/4 vs 2\/4, median cost USD 0\.8 vs 1, median 1 vs 2 min\./)
  assert.match(md, /4 tasks both variants ran: the toolbox at claude @ abc1234, the control from c0\./)
  assert.match(md, /\*\*How to read it\.\*\* .*\*\*Passed\*\* is the value, cost and time are its price/)
  assert.match(md, /\| Passed \| 4\/4 \| 2\/4 \| \+0\.5 \(\+100%\) \|/)
  assert.match(md, /\| Median tokens \| 1000 \| 800 \| \+200 \(\+25%\) \|/)
  assert.match(md, /\| Median cost USD \| 0\.8 \| 1 \| -0\.2 \(-20%\) \|/)
  assert.match(md, /\| Context paid every session \(est\. tokens\) \| 250 \| 0 \| \+250 \|/)
})

test("summarizeEvals keeps the control run apart from the toolbox runs of the same commit", () => {
  const r = (variant) => ({ runtime: "claude", toolbox: "abc", variant, verify: "pass", check: 0, commitsMade: 0, durationMs: 60000, tokens: null })
  assert.deepEqual(summarizeEvals([r(undefined), r("none"), r("toolbox")]).map((s) => [s.group, s.variant, s.runs]), [["claude @ abc", "toolbox", 2], ["claude @ abc", "none", 1]])
})

test("coverage: every hook script the agents run has a timing scenario", () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "ai-toolbox-bench-cov-"))
  try {
    const timed = new Set(scenarios(scratch).flatMap((s) => s.args).map((arg) => path.basename(arg)))
    for (const config of ["hooks/hooks.json", "hooks/codex-hooks.json"]) {
      const text = fs.readFileSync(fileURLToPath(new URL(`../${config}`, import.meta.url)), "utf-8")
      for (const [, script] of text.matchAll(/\/hooks\/([\w-]+\.mjs)/g)) {
        assert.ok(timed.has(script), `${config} runs ${script} but bench/run.mjs has no scenario for it (see bench/README.md)`)
      }
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true })
  }
})
