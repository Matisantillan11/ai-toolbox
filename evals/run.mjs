#!/usr/bin/env node
// Trust eval: runs reference tasks through a runtime in throwaway git worktrees and scores each
// result deterministically (verify.mjs + the task's own acceptance check). The pass rate per
// runtime is the trust number; token usage per run lands in the analytics DB via the collector.
//
// Usage: node evals/run.mjs --project <repo> --tasks <tasks.json> [--runtime claude|codex|opencode] [--task <id>] [--keep]
// tasks.json: [{ "id": "...", "prompt": "...", "base": "<git ref, default HEAD>", "setup": "<shell command, optional>", "check": "<shell command, optional>" }]
// `setup` runs in the fresh worktree before the agent (e.g. installing dependencies the checks need).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VERIFY = fileURLToPath(new URL("../skills/verify-task/scripts/verify.mjs", import.meta.url));
const RESULTS = path.join(process.env.AI_TOOLBOX_HOME_DIR || path.join(os.homedir(), ".ai-toolbox"), "evals.jsonl");
const RUN_TIMEOUT_MS = 60 * 60 * 1000;

// Each runtime runs non-interactively; the guard hook still applies inside the worktree.
// Claude bypasses permission prompts here only because the worktree is disposable.
/** @param {string} runtime @param {string} prompt @returns {[string, string[]]} */
export function buildCommand(runtime, prompt) {
  const full = `Use the ai-toolbox orchestrate skill to do this task without asking questions: ${prompt}`;
  if (runtime === "claude") return ["claude", ["-p", full, "--permission-mode", "bypassPermissions"]];
  if (runtime === "codex") return ["codex", ["exec", "--full-auto", full]];
  if (runtime === "opencode") return ["opencode", ["run", full]];
  throw new Error(`unknown runtime: ${runtime}`);
}

/** @param {{verify: string, check: number | null}} r */
export function passed(r) {
  return r.verify === "pass" && (r.check === null || r.check === 0);
}

function sh(cmd, args, cwd, timeout) {
  return spawnSync(cmd, args, { cwd, encoding: "utf-8", timeout, maxBuffer: 64 * 1024 * 1024 });
}

function runTask(task, { project, runtime, keep }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `eval-${task.id}-`));
  const add = sh("git", ["-C", project, "worktree", "add", "--detach", dir, task.base || "HEAD"]);
  if (add.status !== 0) throw new Error(`worktree add failed: ${add.stderr}`);
  const started = Date.now();
  try {
    if (task.setup && sh("sh", ["-c", task.setup], dir).status !== 0) throw new Error(`setup failed for ${task.id}`);
    const [cmd, args] = buildCommand(runtime, task.prompt);
    const run = sh(cmd, args, dir, RUN_TIMEOUT_MS);
    const verify = sh("node", [VERIFY, "--cwd", dir, "--json"], dir);
    const check = task.check ? sh("sh", ["-c", task.check], dir).status : null;
    const changed = sh("git", ["status", "--porcelain"], dir).stdout.split("\n").filter(Boolean).length;
    const commits = sh("git", ["rev-list", "--count", `${task.base || "HEAD"}..HEAD`], dir).stdout.trim();
    let verifyStatus = "error";
    try {
      verifyStatus = JSON.parse(verify.stdout).status;
    } catch {}
    return {
      task: task.id,
      runtime,
      at: new Date().toISOString(),
      agentExit: run.status,
      verify: verifyStatus,
      check,
      changedFiles: changed,
      commitsMade: Number(commits) || 0, // must stay 0: runs end uncommitted
      durationMs: Date.now() - started,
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
  const results = tasks.map((task) => {
    const result = runTask(task, { project, runtime, keep: args.includes("--keep") });
    fs.appendFileSync(RESULTS, `${JSON.stringify(result)}\n`);
    console.log(`${passed(result) && result.commitsMade === 0 ? "✅" : "❌"} ${task.id} — verify ${result.verify}, check ${result.check ?? "n/a"}, ${result.changedFiles} files, ${result.commitsMade} commits, ${(result.durationMs / 60000).toFixed(1)} min`);
    return result;
  });
  const ok = results.filter((r) => passed(r) && r.commitsMade === 0).length;
  console.log(`\n${runtime}: ${ok}/${results.length} passed · results appended to ${RESULTS}`);
  process.exit(ok === results.length ? 0 : 1);
}
