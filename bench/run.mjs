#!/usr/bin/env node
// Performance benchmark for the toolbox itself: what it costs an agent in time and tokens.
//
//   node bench/run.mjs                compare against bench/baseline.json (free, deterministic inputs)
//   node bench/run.mjs --save         accept the current numbers as the new baseline
//   node bench/run.mjs --json         machine output
//   node bench/run.mjs --runs <n>     hook timing samples per scenario (default 15)
//   node bench/run.mjs --evals [file] summarize live agent runs (evals/run.mjs results) per toolbox commit
//
// Footprint: the context the toolbox adds, measured from the files the agents load (per session, per
// engineering prompt, per skill use). It is exact for a given tree, so tests/bench.test.mjs gates it
// against the baseline: growth has to be accepted on purpose with --save.
// Hooks: wall time of each hook as the agent spawns it, minus nothing — node startup is reported
// separately so the toolbox's own share is visible. Timing is machine-dependent and only reported.
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const BASELINE = path.join(ROOT, "bench", "baseline.json")
const EVALS = path.join(process.env.AI_TOOLBOX_HOME_DIR || path.join(os.homedir(), ".ai-toolbox"), "evals.jsonl")

// shortcut: ~4 characters per token for English prose and code; swap for a provider tokenizer when exact counts matter.
export const estimateTokens = (text) => Math.ceil(String(text).length / 4)

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf-8")
const skillNames = () => fs.readdirSync(path.join(ROOT, "skills"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
const description = (text) => text.match(/^description:\s*(.+)$/m)?.[1] ?? ""
const dirTokens = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".md")).reduce((sum, f) => sum + estimateTokens(fs.readFileSync(path.join(dir, f), "utf-8")), 0) : 0)

/** Tokens the toolbox puts in front of the model, grouped by when it is paid. */
export async function footprint() {
  const { SESSION_CONTEXT } = await import(path.join(ROOT, "hooks", "session-start.mjs"))
  const { NUDGE } = await import(path.join(ROOT, "hooks", "orchestrate-nudge.mjs"))
  const skills = {}
  let listing = 0
  for (const name of skillNames()) {
    const text = read(`skills/${name}/SKILL.md`)
    const line = estimateTokens(`${name}: ${description(text)}`)
    listing += line
    skills[name] = { listing: line, skill: estimateTokens(text), references: dirTokens(path.join(ROOT, "skills", name, "references")) }
  }
  return {
    // Every session pays the skill listing (name + description) and the session context.
    perSession: { sessionContext: estimateTokens(SESSION_CONTEXT), skillListing: listing },
    // Every prompt the nudge matches pays the nudge line.
    perEngineeringPrompt: { nudge: estimateTokens(NUDGE) },
    // Using a skill loads its SKILL.md; references load only when the skill reads them.
    perSkillUse: skills,
  }
}

// One scenario per hook path an agent actually triggers, with realistic stdin. Every hook wired in
// hooks/*.json needs at least one (tests/bench.test.mjs checks it); see bench/README.md to add one.
export function scenarios(scratch) {
  const transcript = path.join(scratch, "transcript.jsonl")
  const turn = [
    { type: "user", message: { content: "fix the login bug" } },
    { type: "assistant", message: { content: [{ type: "text", text: "[ai-toolbox] intent=bug_fix" }, { type: "tool_use", name: "Edit", input: { file_path: "src/login.js" } }] } },
    { type: "assistant", message: { content: [{ type: "text", text: "Done." }] } },
  ]
  fs.writeFileSync(transcript, turn.map((r) => JSON.stringify(r)).join("\n"))
  const hook = (file) => path.join(ROOT, "hooks", file)
  const stop = JSON.stringify({ transcript_path: transcript, cwd: scratch, session_id: "bench" })
  return [
    { name: "node startup (reference)", args: ["-e", ""], input: "", exit: 0 },
    { name: "session-start", args: [hook("session-start.mjs")], input: "", exit: 0 },
    { name: "orchestrate-nudge (engineering prompt)", args: [hook("orchestrate-nudge.mjs")], input: JSON.stringify({ prompt: "fix the login redirect" }), exit: 0 },
    { name: "orchestrate-nudge (question)", args: [hook("orchestrate-nudge.mjs")], input: JSON.stringify({ prompt: "how do the tests run?" }), exit: 0 },
    { name: "guard (allowed command)", args: [hook("guard.mjs")], input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "git status" }, cwd: scratch }), exit: 0 },
    { name: "guard (blocked command)", args: [hook("guard.mjs")], input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "git push" }, cwd: scratch }), exit: 2 },
    { name: "report-guard (code-change turn)", args: [hook("report-guard.mjs")], input: stop, exit: 0 },
    { name: "token-collector (Stop)", args: [hook("token-collector.mjs")], input: stop, exit: 0 },
  ]
}

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]
const round = (ms) => Math.round(ms * 10) / 10

/** Spawns each hook `runs` times; returns ms stats per scenario. Throws if a hook exits unexpectedly. */
export function hookTimings(runs = 15) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "ai-toolbox-bench-"))
  // The collector writes analytics and logs; keep them out of the user's real database.
  const env = { ...process.env, AI_TOOLBOX_HOME_DIR: scratch, AI_TOOLBOX_ANALYTICS_HOME_DIR: scratch, AI_TOOLBOX_COLLECT_DELAY_MS: "0", AI_TOOLBOX_GUARD: "on" }
  try {
    const results = {}
    for (const s of scenarios(scratch)) {
      const samples = []
      for (let i = 0; i < runs; i++) {
        const start = process.hrtime.bigint()
        const r = spawnSync(process.execPath, s.args, { input: s.input, encoding: "utf-8", env, cwd: scratch })
        samples.push(Number(process.hrtime.bigint() - start) / 1e6)
        if (r.status !== s.exit) throw new Error(`${s.name}: exit ${r.status}, expected ${s.exit}\n${r.stderr}`)
      }
      samples.sort((a, b) => a - b)
      results[s.name] = { median: round(percentile(samples, 50)), p95: round(percentile(samples, 95)), min: round(samples[0]) }
    }
    return results
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true })
  }
}

const flatten = (obj, prefix = "") =>
  Object.entries(obj).flatMap(([k, v]) => (typeof v === "object" && v !== null ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]]))

/** Footprint entries that grew past the baseline (new entries count as growth from 0). */
export function footprintRegressions(current, baseline) {
  const base = new Map(flatten(baseline ?? {}))
  return flatten(current).filter(([key, value]) => value > (base.get(key) ?? 0)).map(([key, value]) => ({ key, baseline: base.get(key) ?? 0, current: value }))
}

/** Live runs grouped by runtime and toolbox commit: pass rate, median duration and tokens. */
export function summarizeEvals(lines) {
  const groups = new Map()
  for (const r of lines) {
    const key = `${r.runtime} @ ${r.toolbox ?? "unknown"}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(r)
  }
  const median = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null)
  return [...groups].map(([key, runs]) => {
    const withTokens = runs.filter((r) => r.tokens)
    const total = (t) => t.input + t.cacheRead + t.cacheWrite + t.output
    return {
      group: key,
      runs: runs.length,
      passed: runs.filter((r) => r.verify === "pass" && (r.check === null || r.check === 0) && !r.commitsMade).length,
      medianMinutes: runs.length ? Math.round(median(runs.map((r) => r.durationMs)) / 600) / 100 : null,
      medianTokens: median(withTokens.map((r) => total(r.tokens))),
      medianOutputTokens: median(withTokens.map((r) => r.tokens.output)),
      medianCostUsd: median(withTokens.map((r) => r.tokens.costUsd).filter(Number.isFinite)),
    }
  })
}

// ---- Scores: one 0-100 number per skill and hook, so a human can scan for what to improve first. ----

const clamp = (n) => Math.max(0, Math.min(100, n))
/** 100 at or below `best`, 0 at or above `worst`, linear in between. */
export const linearScore = (value, best, worst) => Math.round(clamp((100 * (worst - value)) / (worst - best)))
export const grade = (score) => (score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "F")

// Skills don't execute; what they cost an agent is context. The weights favour the per-use cost.
export const SKILL_SCORING = {
  load: { weight: 0.5, best: 400, worst: 2625 }, // SKILL.md tokens; worst = the 10,500-byte size budget
  listing: { weight: 0.3, best: 40, worst: 256 }, // name + description tokens, paid every session; worst = 1,024-char spec limit
  deterministic: { weight: 0.2 }, // 100 when the skill runs a script instead of leaving the decision to the model
}
// Hooks run on every session, prompt or tool call; their cost is time on top of node startup.
export const HOOK_SCORING = { best: 5, worst: 100 } // ms of overhead over bare node

/** @param {{listing: number, skill: number}} use @param {boolean} deterministic */
export function scoreSkill(use, deterministic) {
  const { load, listing } = SKILL_SCORING
  const parts = { load: linearScore(use.skill, load.best, load.worst), listing: linearScore(use.listing, listing.best, listing.worst), deterministic: deterministic ? 100 : 0 }
  const score = Math.round(parts.load * load.weight + parts.listing * listing.weight + parts.deterministic * SKILL_SCORING.deterministic.weight)
  return { ...parts, score, grade: grade(score) }
}

export function scoreHook(medianMs, nodeMs) {
  const overhead = round(Math.max(0, medianMs - nodeMs))
  const score = linearScore(overhead, HOOK_SCORING.best, HOOK_SCORING.worst)
  return { overhead, score, grade: grade(score) }
}

/** Whether the skill decides something through a bundled or sibling script. */
const runsScript = (name) => fs.existsSync(path.join(ROOT, "skills", name, "scripts")) || /scripts\/[\w.-]+\.mjs/.test(read(`skills/${name}/SKILL.md`))

export const pluginVersion = () => JSON.parse(read(".claude-plugin/plugin.json")).version
export const reportPath = (version) => path.join(ROOT, "bench", "results", `BENCH-${version}-RESULT.md`)

const signed = (now, then) => (then === undefined ? "new" : now === then ? "=" : `${now > then ? "+" : ""}${round(now - then)}`)

/**
 * The human-first report: what was measured, how to read it, and where to act. Pure, so it is tested.
 * @param {object} report bench report @param {object | null} baseline @param {object[] | null} evals summarizeEvals output
 */
export function renderReport(report, baseline, evals, { scripted = runsScript } = {}) {
  const f = report.footprint
  const base = baseline?.footprint
  const skills = Object.entries(f.perSkillUse).map(([name, use]) => ({ name, use, s: scoreSkill(use, scripted(name)), was: base?.perSkillUse?.[name] }))
    .sort((a, b) => a.s.score - b.s.score || b.use.skill - a.use.skill)
  const nodeMs = report.hooks["node startup (reference)"]?.median ?? 0
  const hooks = Object.entries(report.hooks).filter(([name]) => !name.startsWith("node startup")).map(([name, t]) => ({ name, t, s: scoreHook(t.median, nodeMs) }))
  const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0)
  const skillAvg = avg(skills.map((x) => x.s.score))
  const hookAvg = avg(hooks.map((x) => x.s.score))
  const session = f.perSession.sessionContext + f.perSession.skillListing
  const worst = skills.slice(0, 3).map((x) => `\`${x.name}\` (${x.s.score}, ${x.s.grade})`).join(", ")
  const slowest = [...hooks].sort((a, b) => b.s.overhead - a.s.overhead)[0]

  const lines = [
    `# Benchmark results — ai-toolbox ${report.version}`,
    "",
    `> For human review first. Read the summary, then the tables. Scores are relative guides for where to spend effort, not pass/fail. The pass/fail gate is the token budget in \`tests/bench.test.mjs\`.`,
    "",
    `| Run | |`,
    `|---|---|`,
    `| Toolbox commit | \`${report.toolbox}\` |`,
    `| Machine | ${report.machine}, Node ${report.node} |`,
    `| Hook samples | ${report.runs} per scenario |`,
    `| Compared with | ${baseline ? `baseline from \`${baseline.toolbox}\`` : "no baseline (first run)"} |`,
    "",
    "## Summary",
    "",
    `- **Skills score ${skillAvg}/100 (${grade(skillAvg)})** on average. Start with the lowest: ${worst}.`,
    `- **Hooks score ${hookAvg}/100 (${grade(hookAvg)})**. Bare \`node\` startup takes ${nodeMs} ms; the slowest hook adds ${slowest ? `${slowest.s.overhead} ms (${slowest.name})` : "nothing"} on top of it.`,
    `- **Every session pays ${session} tokens** before any work: the skill listing (${f.perSession.skillListing}) and the session context (${f.perSession.sessionContext}). Each engineering prompt adds ${f.perEngineeringPrompt.nudge} for the orchestrate nudge.`,
    "",
    "## Skills: token usage and score",
    "",
    "Tokens are estimates (about 4 characters per token). *Listing* is paid in every session, *SKILL.md* each time the skill is used, and *references* only when the skill opens them. *Δ* is the change in SKILL.md tokens against the baseline.",
    "",
    "| Skill | Listing | SKILL.md | References | Δ SKILL.md | Script | Load | Session | Score | Grade |",
    "|---|---:|---:|---:|---:|:---:|---:|---:|---:|:---:|",
    ...skills.map(({ name, use, s, was }) =>
      `| \`${name}\` | ${use.listing} | ${use.skill} | ${use.references} | ${signed(use.skill, was?.skill)} | ${s.deterministic ? "yes" : "no"} | ${s.load} | ${s.listing} | **${s.score}** | ${s.grade} |`),
    "",
    "## Hooks: performance and score",
    "",
    "Wall time as the agent spawns each hook. *Overhead* is the median minus bare `node` startup, which is the toolbox's own cost. Timing depends on the machine, so compare runs from the same one.",
    "",
    "| Hook | Median ms | p95 ms | Overhead ms | Score | Grade |",
    "|---|---:|---:|---:|---:|:---:|",
    `| _node startup (reference)_ | ${nodeMs} | ${report.hooks["node startup (reference)"]?.p95 ?? "-"} | - | - | - |`,
    ...hooks.map(({ name, t, s }) => `| ${name} | ${t.median} | ${t.p95} | ${s.overhead} | **${s.score}** | ${s.grade} |`),
    "",
    "## Live agent runs",
    "",
    ...(evals?.length
      ? [
          "From `evals/run.mjs` (paid runs). Token counts follow each provider's own rules, so compare a runtime with itself across commits.",
          "",
          "| Runtime @ commit | Runs | Passed | Median min | Median tokens | Median output | Median cost USD |",
          "|---|---:|---:|---:|---:|---:|---:|",
          ...evals.map((e) => `| ${e.group} | ${e.runs} | ${e.passed} | ${e.medianMinutes ?? "-"} | ${e.medianTokens ?? "-"} | ${e.medianOutputTokens ?? "-"} | ${e.medianCostUsd ?? "-"} |`),
        ]
      : ["No live runs recorded yet. Run `node evals/run.mjs --project . --tasks evals/tasks.json --runtime claude` (paid), then rerun the benchmark to include time, tokens and cost per run here."]),
    "",
    "## How the scores are computed",
    "",
    `- **Skill score** = ${SKILL_SCORING.load.weight * 100}% *Load* + ${SKILL_SCORING.listing.weight * 100}% *Session* + ${SKILL_SCORING.deterministic.weight * 100}% *Script*. Each part scores 0 to 100:`,
    `  - *Load* is 100 at ≤${SKILL_SCORING.load.best} SKILL.md tokens and 0 at ${SKILL_SCORING.load.worst} (the 10,500-byte size budget).`,
    `  - *Session* is 100 at ≤${SKILL_SCORING.listing.best} listing tokens and 0 at ${SKILL_SCORING.listing.worst} (the 1,024-character description limit).`,
    "  - *Script* is 100 when the skill decides through a script instead of the model.",
    `- **Hook score** is 100 at ≤${HOOK_SCORING.best} ms overhead and 0 at ${HOOK_SCORING.worst} ms.`,
    "- **Grades:** A ≥90, B ≥75, C ≥60, D ≥40, F below 40.",
    "",
    "Regenerate with `node bench/run.mjs`. Accept new token numbers as the baseline with `node bench/run.mjs --save`.",
    "",
  ]
  return lines.join("\n")
}

const delta = (now, then) => (then === undefined ? "" : now === then ? " (=)" : ` (${now > then ? "+" : ""}${round(now - then)})`)

function printReport(report, baseline) {
  const base = new Map(flatten(baseline?.footprint ?? {}))
  const f = report.footprint
  console.log(`Context footprint (estimated tokens) — toolbox ${report.toolbox}`)
  for (const group of ["perSession", "perEngineeringPrompt"]) {
    for (const [k, v] of Object.entries(f[group])) console.log(`  ${group}.${k}: ${v}${delta(v, base.get(`${group}.${k}`))}`)
  }
  console.log("  perSkillUse (SKILL.md / references):")
  for (const [name, v] of Object.entries(f.perSkillUse)) {
    console.log(`    ${name}: ${v.skill}${delta(v.skill, base.get(`perSkillUse.${name}.skill`))} / ${v.references}${delta(v.references, base.get(`perSkillUse.${name}.references`))}`)
  }
  console.log(`\nHook wall time (ms, ${report.runs} runs: median / p95) — ${report.machine}`)
  for (const [name, t] of Object.entries(report.hooks)) {
    const was = baseline?.hooks?.[name]?.median
    console.log(`  ${name}: ${t.median} / ${t.p95}${was === undefined ? "" : ` (baseline median ${was})`}`)
  }
}

export async function main(argv = process.argv.slice(2)) {
  const opt = (name, fallback) => (argv.includes(name) && argv[argv.indexOf(name) + 1] && !argv[argv.indexOf(name) + 1].startsWith("--") ? argv[argv.indexOf(name) + 1] : fallback)
  if (argv.includes("--evals")) {
    const file = opt("--evals", EVALS)
    if (!fs.existsSync(file)) {
      console.error(`bench: no eval results at ${file}; run node evals/run.mjs first`)
      return 2
    }
    const lines = fs.readFileSync(file, "utf-8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
    const summary = summarizeEvals(lines)
    if (argv.includes("--json")) console.log(JSON.stringify(summary, null, 2))
    else console.table(summary)
    return 0
  }

  const runs = Number(opt("--runs", 15))
  if (!Number.isInteger(runs) || runs < 1) {
    console.error("bench: --runs needs a positive integer")
    return 2
  }
  const { toolboxVersion } = await import(path.join(ROOT, "evals", "run.mjs"))
  const report = {
    version: pluginVersion(),
    toolbox: toolboxVersion(ROOT),
    node: process.version,
    machine: `${os.platform()}-${os.arch()} ${os.cpus()[0]?.model ?? ""}`.trim(),
    runs,
    footprint: await footprint(),
    hooks: hookTimings(runs),
  }
  const baseline = fs.existsSync(BASELINE) ? JSON.parse(fs.readFileSync(BASELINE, "utf-8")) : null
  if (argv.includes("--save")) fs.writeFileSync(BASELINE, `${JSON.stringify(report, null, 2)}\n`)
  if (argv.includes("--json")) console.log(JSON.stringify(report, null, 2))
  else printReport(report, argv.includes("--save") ? null : baseline)
  if (argv.includes("--save")) console.error(`\nbaseline saved to ${path.relative(process.cwd(), BASELINE)}`)

  const evals = fs.existsSync(EVALS) ? summarizeEvals(fs.readFileSync(EVALS, "utf-8").split("\n").filter(Boolean).map((l) => JSON.parse(l))) : null
  const md = reportPath(report.version)
  fs.mkdirSync(path.dirname(md), { recursive: true })
  fs.writeFileSync(md, renderReport(report, argv.includes("--save") ? null : baseline, evals))
  console.error(`report written to ${path.relative(process.cwd(), md)}`)
  return 0
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main()
}
