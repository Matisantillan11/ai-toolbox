#!/usr/bin/env node
// Deterministic start-of-task context: repo state and the facts orchestrate would otherwise gather call by call.
// It decides whether a branch is needed (on the default branch → yes); the agent decides everything else.
// Usage: node context.mjs [--cwd <dir>] [--json]
// Exit: 0 printed · 2 not a git repository.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const git = (cwd, ...args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf-8" });
  return r.status === 0 ? r.stdout.trim() : null;
};

/** @param {string} cwd */
export function context(cwd) {
  const root = git(cwd, "rev-parse", "--show-toplevel");
  if (!root) return null;
  const branch = git(root, "branch", "--show-current") || "(detached)";
  const remoteHead = git(root, "symbolic-ref", "--short", "refs/remotes/origin/HEAD")?.replace(/^origin\//, "");
  const defaultBranch = remoteHead ?? ["main", "master"].find((b) => git(root, "rev-parse", "--verify", "--quiet", `refs/heads/${b}`) !== null) ?? null;
  const docs = (dir) => (fs.existsSync(path.join(root, dir)) ? fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith(".md")).sort().reverse().map((f) => `${dir}/${f}`) : []);
  const config = path.join(root, ".ai-toolbox", "project.json");
  return {
    repo: path.basename(root),
    branch,
    defaultBranch,
    needsBranch: branch === defaultBranch,
    changedFiles: (git(root, "status", "--porcelain") ?? "").split("\n").filter(Boolean).length,
    instructions: ["AGENTS.md", "CLAUDE.md"].find((f) => fs.existsSync(path.join(root, f))) ?? null,
    checks: fs.existsSync(config) ? ".ai-toolbox/project.json" : fs.existsSync(path.join(root, "package.json")) ? "package.json scripts" : "none configured",
    plans: [...docs("docs/plans"), ...docs("docs/specs")].slice(0, 10),
  };
}

/** @param {NonNullable<ReturnType<typeof context>>} c */
export function formatReport(c) {
  return [
    `repo: ${c.repo} (nkn project) · instructions: ${c.instructions ?? "none — consider init-project"}`,
    `branch: ${c.branch} · default: ${c.defaultBranch ?? "unknown"} · ${c.needsBranch ? "on the default branch: create <issue-number-or-type>/<slug> before editing" : "ok to edit here"}`,
    `uncommitted files: ${c.changedFiles} · checks: ${c.checks}`,
    `plans/specs: ${c.plans.length ? c.plans.join(", ") : "none"}`,
  ].join("\n");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const cwd = path.resolve(args.includes("--cwd") ? args[args.indexOf("--cwd") + 1] : process.cwd());
  const c = context(cwd);
  if (!c) {
    process.stderr.write(`${cwd} is not a git repository\n`);
    process.exit(2);
  }
  process.stdout.write(`${args.includes("--json") ? JSON.stringify(c, null, 2) : formatReport(c)}\n`);
}
