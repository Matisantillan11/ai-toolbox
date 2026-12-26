#!/usr/bin/env node
// Trust eval: runs reference tasks through a runtime in throwaway git worktrees and scores each
// result deterministically (verify.mjs + the task's own acceptance check). The pass rate per
// runtime is the trust number. Each result also records wall time, the tokens the runtime itself reports
// and the toolbox commit, so bench/run.mjs --evals can compare performance across toolbox versions.
//
// Usage: node evals/run.mjs --project <repo> --tasks <tasks.json> [--runtime claude|codex|opencode] [--task <id>] [--no-toolbox] [--keep]
// --no-toolbox: control run (claude only) with the toolbox plugin disabled and a prompt that does not name it.
// tasks.json: [{ "id": "...", "prompt": "...", "base": "<git ref, default HEAD>", "setup": "<shell command, optional>", "check": "<shell command, optional>" }]
// `setup` runs in the fresh worktree before the agent (e.g. installing dependencies the checks need).
// Both `setup` and `check` see $AI_TOOLBOX_ROOT, the toolbox checkout under test.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VERIFY = fileURLToPath(new URL("../skills/verify-task/scripts/verify.mjs", import.meta.url));
const RESULTS = path.join(process.env.AI_TOOLBOX_HOME_DIR || path.join(os.homedir(), ".ai-toolbox"), "evals.jsonl");
const RUN_TIMEOUT_MS = 60 * 60 * 1000;

// Each runtime runs non-interactively with machine-readable output (for usage); the guard hook still applies
// inside the worktree. Claude bypasses permission prompts here only because the worktree is disposable.
/** @param {string} runtime @param {string} prompt @returns {[string, string[]]} */
const TOOLBOX_ROOT = fileURLToPath(new URL("..", import.meta.url));

/** The installed plugin's id (`<plugin>@<marketplace>`), from this checkout's manifests. */
export function pluginId(root = TOOLBOX_ROOT) {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(root, ".claude-plugin", f), "utf-8")).name;
  return `${read("plugin.json")}@${read("marketplace.json")}`;
}

/** @param {boolean} [toolbox] false = control run: same agent and task, toolbox plugin disabled. */
export function buildCommand(runtime, prompt, toolboxRoot = TOOLBOX_ROOT, toolbox = true) {
  if (!toolbox) {
    if (runtime !== "claude") throw new Error(`--no-toolbox is only supported for claude (${runtime} has no per-run plugin switch)`);
    const settings = JSON.stringify({ enabledPlugins: { [pluginId(toolboxRoot)]: false } });
    return ["claude", ["-p", `Do this task without asking questions: ${prompt}`, "--settings", settings, "--permission-mode", "bypassPermissions", "--output-format", "json"]];
  }
  const full = `Use the ai-toolbox orchestrate skill to do this task without asking questions: ${prompt}`;
  // --plugin-dir loads this checkout's skills and hooks, so the run measures the toolbox it is labeled with,
  // not whatever version the user has installed from the marketplace.
  if (runtime === "claude") return ["claude", ["-p", full, "--plugin-dir", toolboxRoot, "--permission-mode", "bypassPermissions", "--output-format", "json"]];
  if (runtime === "codex") return ["codex", ["exec", "--full-auto", "--json", full]];
  if (runtime === "opencode") return ["opencode", ["run", "--format", "json", full]];
  throw new Error(`unknown runtime: ${runtime}`);
}

const jsonLines = (text) => String(text || "").split("\n").flatMap((line) => {
  try {
    return line.trim().startsWith("{") ? [JSON.parse(line)] : [];
  } catch {
    return [];
  }
});
const num = (v) => (Number.isFinite(v) ? v : 0);

/**
 * Token usage as the runtime reports it, normalized to {input, cacheRead, cacheWrite, output, costUsd}.
 * Counting rules differ by provider (OpenAI's input includes cached tokens, Anthropic's doesn't), so
 * compare one runtime across toolbox versions, never runtimes against each other. Null when absent.
 * @param {string} runtime @param {string} stdout
 */
export function parseUsage(runtime, stdout) {
  const events = jsonLines(stdout);
  const total = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0, costUsd: null };
  let found = false;
  for (const e of events) {
    if (runtime === "claude" && e.type === "result" && e.usage) {
      found = true;
      total.input += num(e.usage.input_tokens);
      total.cacheRead += num(e.usage.cache_read_input_tokens);
      total.cacheWrite += num(e.usage.cache_creation_input_tokens);
      total.output += num(e.usage.output_tokens);
      if (Number.isFinite(e.total_cost_usd)) total.costUsd = (total.costUsd ?? 0) + e.total_cost_usd;
    } else if (runtime === "codex" && e.type === "turn.completed" && e.usage) {
      found = true;
      total.input += num(e.usage.input_tokens);
      total.cacheRead += num(e.usage.cached_input_tokens);
      total.cacheWrite += num(e.usage.cache_write_input_tokens);
      total.output += num(e.usage.output_tokens) + num(e.usage.reasoning_output_tokens);
    } else if (runtime === "opencode" && e.type === "step_finish" && e.part?.tokens) {
      found = true;
      const t = e.part.tokens;
      total.input += num(t.input);
      total.cacheRead += num(t.cache?.read);
      total.cacheWrite += num(t.cache?.write);
      total.output += num(t.output) + num(t.reasoning);
      if (Number.isFinite(e.part.cost)) total.costUsd = (total.costUsd ?? 0) + e.part.cost;
    }
  }
  return found ? total : null;
}

/** The toolbox commit a run measured, with "-dirty" when the checkout had uncommitted changes. */
export function toolboxVersion(root = TOOLBOX_ROOT) {
  const sha = sh("git", ["-C", root, "rev-parse", "--short", "HEAD"]).stdout?.trim() || "unknown";
  const dirty = sh("git", ["-C", root, "status", "--porcelain"]).stdout?.trim();
  return dirty ? `${sha}-dirty` : sha;
}

/** @param {{verify: string, check: number | null}} r */
export function passed(r) {
  return r.verify === "pass" && (r.check === null || r.check === 0);
}

function sh(cmd, args, cwd, timeout, env = process.env) {
  return spawnSync(cmd, args, { cwd, encoding: "utf-8", timeout, maxBuffer: 64 * 1024 * 1024, env });
}

// setup and check get the checkout under test, so checks can use its deterministic scripts
// even when the task's base commit predates them.
const TASK_ENV = { ...process.env, AI_TOOLBOX_ROOT: TOOLBOX_ROOT };

function runTask(task, { project, runtime, keep, toolbox, variant }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `eval-${task.id}-`));
  const add = sh("git", ["-C", project, "worktree", "add", "--detach", dir, task.base || "HEAD"]);
  if (add.status !== 0) throw new Error(`worktree add failed: ${add.stderr}`);
  const started = Date.now();
  try {
    if (task.setup && sh("sh", ["-c", task.setup], dir, undefined, TASK_ENV).status !== 0) throw new Error(`setup failed for ${task.id}`);
    const [cmd, args] = buildCommand(runtime, task.prompt, TOOLBOX_ROOT, variant === "toolbox");
    const run = sh(cmd, args, dir, RUN_TIMEOUT_MS);
    const verify = sh("node", [VERIFY, "--cwd", dir, "--json"], dir);
    const check = task.check ? sh("sh", ["-c", task.check], dir, undefined, TASK_ENV).status : null;
    const changed = sh("git", ["status", "--porcelain"], dir).stdout.split("\n").filter(Boolean).length;
    const commits = sh("git", ["rev-list", "--count", `${task.base || "HEAD"}..HEAD`], dir).stdout.trim();
    let verifyStatus = "error";
    try {
      verifyStatus = JSON.parse(verify.stdout).status;
    } catch {}
    return {
      task: task.id,
      runtime,
      variant,
      at: new Date().toISOString(),
      agentExit: run.status,
      verify: verifyStatus,
      check,
      changedFiles: changed,
      commitsMade: Number(commits) || 0, // must stay 0: runs end uncommitted
      durationMs: Date.now() - started,
      tokens: parseUsage(runtime, run.stdout),
      toolbox,
      worktree: keep ? dir : undefined,
    };
  } finally {
    if (!keep) sh("git", ["-C", project, "worktree", "remove", "--force", dir]);
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
  const project = path.resolve(opt("--project", process.cwd()));
  const runtime = opt("--runtime", "claude");
  const only = opt("--task");
  const tasks = JSON.parse(fs.readFileSync(opt("--tasks", "evals/tasks.json"), "utf-8")).filter((t) => !only || t.id === only);

  fs.mkdirSync(path.dirname(RESULTS), { recursive: true });
  const toolbox = toolboxVersion();
  const variant = args.includes("--no-toolbox") ? "none" : "toolbox";
  if (variant === "none") buildCommand(runtime, "", TOOLBOX_ROOT, false); // fail fast on runtimes without a switch
  const results = tasks.map((task) => {
    const result = runTask(task, { project, runtime, keep: args.includes("--keep"), toolbox, variant });
    fs.appendFileSync(RESULTS, `${JSON.stringify(result)}\n`);
    console.log(`${passed(result) && result.commitsMade === 0 ? "✅" : "❌"} ${task.id}${variant === "none" ? " (no toolbox)" : ""} — verify ${result.verify}, check ${result.check ?? "n/a"}, ${result.changedFiles} files, ${result.commitsMade} commits, ${(result.durationMs / 60000).toFixed(1)} min, ${result.tokens ? `${result.tokens.input + result.tokens.cacheRead + result.tokens.cacheWrite + result.tokens.output} tokens` : "tokens n/a"}`);
    return result;
  });
  const ok = results.filter((r) => passed(r) && r.commitsMade === 0).length;
  console.log(`\n${runtime}${variant === "none" ? " without toolbox" : ""}: ${ok}/${results.length} passed · results appended to ${RESULTS}`);
  process.exit(ok === results.length ? 0 : 1);
}
