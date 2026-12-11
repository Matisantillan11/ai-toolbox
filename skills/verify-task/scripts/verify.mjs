#!/usr/bin/env node
// Deterministic verification: runs the project's checks and derives the verdict from exit codes.
// The agent reports this output; it never decides whether a check passed.
//
// Checks come from `.ai-toolbox/project.json` → { "verify": { "<name>": "<command>", ... } },
// otherwise from well-known package.json scripts (types, lint, format, test, build).
// Usage: node verify.mjs [--cwd <dir>] [--json]
// Exit: 0 pass · 1 fail · 2 no checks found (unverifiable is never a pass).
// Each CLI run stamps the verdict and the working-tree fingerprint it verified into the git dir,
// so the Stop hook (hooks/report-guard.mjs) can tell whether verification ran on the final diff.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KNOWN_SCRIPTS = [
  ["types", ["check:types", "typecheck", "type-check", "check-types", "tsc"]],
  ["lint", ["check:lint", "lint"]],
  ["format", ["check:format", "format:check", "prettier:check"]],
  ["test", ["test"]],
  ["build", ["build"]],
];
const TAIL_LINES = 30;
const CHECK_TIMEOUT_MS = 15 * 60 * 1000;

/** @param {string} cwd @returns {{source: string, checks: {name: string, command: string}[]}} */
export function resolveChecks(cwd) {
  const config = readJson(path.join(cwd, ".ai-toolbox", "project.json"));
  if (config?.verify && typeof config.verify === "object") {
    return { source: ".ai-toolbox/project.json", checks: Object.entries(config.verify).map(([name, command]) => ({ name, command: String(command) })) };
  }

  // shortcut: only Node projects are inferred; other stacks declare checks in .ai-toolbox/project.json.
  const scripts = readJson(path.join(cwd, "package.json"))?.scripts ?? {};
  const pm = packageManager(cwd);
  const checks = [];
  for (const [name, candidates] of KNOWN_SCRIPTS) {
    const script = candidates.find((s) => typeof scripts[s] === "string" && !/no test specified/.test(scripts[s]));
    if (script) checks.push({ name, command: `${pm} run ${script}` });
  }
  return { source: "package.json", checks };
}

/** @param {string} cwd */
export function runChecks(cwd) {
  const { source, checks } = resolveChecks(cwd);
  const results = checks.map(({ name, command }) => {
    const started = Date.now();
    const run = spawnSync(command, {
      cwd,
      shell: true,
      encoding: "utf-8",
      timeout: CHECK_TIMEOUT_MS,
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, CI: "true", FORCE_COLOR: "0" }, // CI=true stops watch modes
    });
    const exitCode = run.status ?? 1;
    const output = `${run.stdout ?? ""}${run.stderr ?? ""}${run.error ? `\n${run.error.message}` : ""}`;
    return {
      name,
      command,
      passed: exitCode === 0,
      exitCode,
      durationMs: Date.now() - started,
      outputTail: exitCode === 0 ? "" : output.trimEnd().split("\n").slice(-TAIL_LINES).join("\n"),
    };
  });
  const status = results.length === 0 ? "unconfigured" : results.every((r) => r.passed) ? "pass" : "fail";
  return { status, source, cwd, checks: results };
}

/** @param {ReturnType<typeof runChecks>} report */
export function formatReport(report) {
  if (report.status === "unconfigured") {
    return "VERIFY: UNCONFIGURED — no checks found. Add .ai-toolbox/project.json {\"verify\": {\"test\": \"<command>\"}}.";
  }
  const lines = [`VERIFY: ${report.status.toUpperCase()} (checks from ${report.source})`];
  for (const c of report.checks) {
    lines.push(`${c.passed ? "✅" : "❌"} ${c.name} — \`${c.command}\` (exit ${c.exitCode}, ${(c.durationMs / 1000).toFixed(1)}s)`);
  }
  for (const c of report.checks.filter((r) => !r.passed)) {
    lines.push("", `--- ${c.name}: last ${TAIL_LINES} lines ---`, c.outputTail);
  }
  return lines.join("\n");
}

/**
 * Tree id of the whole working tree (tracked changes + untracked, .gitignore honored), via a
 * throwaway copy of the index so the user's staging area is never touched. Null outside git.
 * @param {string} cwd
 */
export function treeFingerprint(cwd) {
  const git = (args, env = {}) => spawnSync("git", args, { cwd, encoding: "utf-8", env: { ...process.env, ...env } });
  const realIndex = git(["rev-parse", "--path-format=absolute", "--git-path", "index"]);
  if (realIndex.status !== 0) return null;
  const index = path.join(os.tmpdir(), `ai-toolbox-index-${process.pid}-${Date.now()}`);
  try {
    // Copying the real index keeps its stat cache, so `add -A` only rehashes changed files.
    if (fs.existsSync(realIndex.stdout.trim())) fs.copyFileSync(realIndex.stdout.trim(), index);
    const env = { GIT_INDEX_FILE: index };
    if (git(["add", "-A"], env).status !== 0) return null;
    const tree = git(["write-tree"], env);
    return tree.status === 0 ? tree.stdout.trim() : null;
  } finally {
    fs.rmSync(index, { force: true });
  }
}

/** Where the last verification stamp lives (inside the git dir, so it is never part of the diff). */
export function stampPath(cwd) {
  const run = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-path", "ai-toolbox-verify.json"], { cwd, encoding: "utf-8" });
  return run.status === 0 ? run.stdout.trim() : null;
}

/** @param {string} cwd @returns {{status: string, tree: string, at: string} | null} */
export function readStamp(cwd) {
  const file = stampPath(cwd);
  return file ? readJson(file) : null;
}

function writeStamp(cwd, status) {
  const file = stampPath(cwd);
  const tree = file && treeFingerprint(cwd);
  if (tree) fs.writeFileSync(file, JSON.stringify({ status, tree, at: new Date().toISOString() }));
}

function packageManager(cwd) {
  if (fs.existsSync(path.join(cwd, "pnpm-lock.yaml"))) return "pnpm";
  if (fs.existsSync(path.join(cwd, "yarn.lock"))) return "yarn";
  if (fs.existsSync(path.join(cwd, "bun.lockb")) || fs.existsSync(path.join(cwd, "bun.lock"))) return "bun";
  return "npm";
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return null;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const cwdAt = args.indexOf("--cwd");
  const cwd = path.resolve(cwdAt >= 0 ? args[cwdAt + 1] : process.cwd());
  const report = runChecks(cwd);
  writeStamp(cwd, report.status);
  process.stdout.write(`${args.includes("--json") ? JSON.stringify(report, null, 2) : formatReport(report)}\n`);
  process.exit(report.status === "pass" ? 0 : report.status === "fail" ? 1 : 2);
}
