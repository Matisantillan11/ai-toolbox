#!/usr/bin/env node
// Deterministic issue helpers: can we file at all, and is the body complete against the template.
// The agent triages with the user and writes the body; this script gates `gh issue create`.
// Usage: node issue.mjs preflight [--cwd <dir>]
//        node issue.mjs check <body-file> [--template <file>] [--cwd <dir>]
// Exit: 0 ok · 1 not ready (missing gh/auth/remote, or incomplete body) · 2 usage error.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TEMPLATES = ["templates/issue_template.md", ".github/ISSUE_TEMPLATE.md", ".github/issue_template.md"];
const DEFAULT_SECTIONS = ["Expected Behavior", "Current Behavior", "Steps to Reproduce", "Context (Environment)"];
const OPTIONAL = /possible solution/i;

/** Required `## ` sections from the project's issue template, else the toolbox defaults. */
export function templateSections(root, template) {
  const file = template ?? TEMPLATES.map((t) => path.join(root, t)).find((t) => fs.existsSync(t));
  if (!file || !fs.existsSync(file)) return DEFAULT_SECTIONS;
  return [...fs.readFileSync(file, "utf-8").matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => m[1]).filter((s) => !OPTIONAL.test(s));
}

/** Sections that are missing, empty, or still hold placeholder steps. Empty means ready to file. */
export function checkBody(body, sections) {
  const problems = [];
  const clean = body.replace(/<!--[\s\S]*?-->/g, "");
  for (const s of sections) {
    const m = clean.match(new RegExp(`^##\\s+${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "im"));
    if (!m) { problems.push(`missing section: ${s}`); continue; }
    const rest = clean.slice(m.index + m[0].length);
    const content = rest.slice(0, rest.search(/^##\s/m) === -1 ? undefined : rest.search(/^##\s/m));
    const filled = content.split("\n").map((l) => l.trim()).filter((l) => l && !/^\d+\.$/.test(l));
    if (!filled.length) problems.push(`empty section: ${s}`);
    else if (/^\d+\.$/m.test(content.trim())) problems.push(`placeholder steps left in: ${s}`);
  }
  return problems;
}

/** gh installed and authenticated, and an origin remote to file against. */
export function preflight(cwd, run = (cmd, args) => spawnSync(cmd, args, { cwd, encoding: "utf-8" })) {
  const problems = [];
  const gh = run("gh", ["--version"]);
  if (gh.error || gh.status !== 0) problems.push("gh is not installed (https://cli.github.com)");
  else if (run("gh", ["auth", "status"]).status !== 0) problems.push("gh is not authenticated: run `! gh auth login`");
  const origin = run("git", ["remote", "get-url", "origin"]);
  if (origin.status !== 0) problems.push("no origin remote to file the issue against");
  return { problems, repo: origin.status === 0 ? origin.stdout.trim() : null };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const [cmd, arg, ...rest] = process.argv.slice(2);
  const all = [arg, ...rest];
  const opt = (name) => (all.includes(name) ? all[all.indexOf(name) + 1] : undefined);
  const root = path.resolve(opt("--cwd") ?? process.cwd());
  let problems;
  if (cmd === "preflight") {
    const r = preflight(root);
    problems = r.problems;
    if (!problems.length) process.stdout.write(`ready to file against ${r.repo}\n`);
  } else if (cmd === "check" && arg && fs.existsSync(arg)) {
    problems = checkBody(fs.readFileSync(arg, "utf-8"), templateSections(root, opt("--template")));
    if (!problems.length) process.stdout.write("issue body complete\n");
  } else {
    process.stderr.write("Usage: node issue.mjs preflight | node issue.mjs check <body-file> [--template <file>]\n");
    process.exit(2);
  }
  if (problems.length) process.stdout.write(`not ready:\n${problems.map((p) => `- ${p}`).join("\n")}\n`);
  process.exit(problems.length ? 1 : 0);
}
