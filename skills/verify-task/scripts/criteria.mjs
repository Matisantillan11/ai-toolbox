#!/usr/bin/env node
// Deterministic inputs for the scorecard: which change (docs/changes/<name>/) belongs to this branch, its acceptance
// criteria as a numbered list, its open tasks, and the files the diff touched. The agent judges each against the code.
// Usage: node criteria.mjs [--cwd <dir>] [--change <name>] [--base-branch <base>] [--json]
// Exit: 0 criteria found · 1 no change or no criteria (use the issue or inline criteria) · 2 not a git repo.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tasks } from "../../propose/scripts/change.mjs";

const CHANGES = "docs/changes";
const git = (cwd, ...args) => { const r = spawnSync("git", args, { cwd, encoding: "utf-8" }); return r.status === 0 ? r.stdout.trim() : null; };

/** The change named like the branch (`feat/42-csv-export` → `csv-export`), else the one the working tree touches. */
export function findChange(root, branch) {
  const slug = (branch ?? "").split("/").pop().replace(/^\d+-/, "");
  const abs = path.join(root, CHANGES);
  const names = fs.existsSync(abs) ? fs.readdirSync(abs, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  if (slug && names.includes(slug)) return slug;
  const changed = (git(root, "status", "--porcelain", "--untracked-files=all") ?? "").split("\n").map((l) => l.slice(3));
  return names.filter((n) => changed.some((f) => f.startsWith(`${CHANGES}/${n}/`))).sort().pop() ?? null;
}

/** `- [ ]` / `- [x]` items under every "Acceptance criteria" heading or bold label. */
export function extractCriteria(text) {
  const out = [];
  let inside = false;
  let level = 0;
  let labelIndent = -1; // set for a bold "Acceptance criteria:" label nested in a list
  for (const line of text.split("\n")) {
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { if (/acceptance criteria/i.test(h[2])) { inside = true; level = h[1].length; labelIndent = -1; } else if (h[1].length <= level) inside = false; continue; }
    const label = line.match(/^(\s*)\**acceptance criteria:?\**:?\s*$/i);
    if (label) { inside = true; level = 7; labelIndent = label[1].length; continue; }
    const item = line.match(/^(\s*)- \[([ x])\]\s+(.+)$/);
    if (!inside || !item) continue;
    if (labelIndent >= 0 && item[1].length < labelIndent) { inside = false; continue; } // next list item, not a criterion
    out.push({ text: item[3].trim(), checked: item[2] === "x" });
  }
  return out;
}

/** Files the change touches: working tree against HEAD plus untracked, or the branch against a base. */
export function changedFiles(root, base) {
  const list = base ? git(root, "diff", "--name-only", `${base}...HEAD`) : [git(root, "diff", "--name-only", "HEAD"), git(root, "ls-files", "--others", "--exclude-standard")].filter(Boolean).join("\n");
  return [...new Set((list ?? "").split("\n").filter(Boolean))].sort();
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const root = git(path.resolve(opt("--cwd") ?? process.cwd()), "rev-parse", "--show-toplevel");
  if (!root) {
    process.stderr.write("criteria: not a git repository\n");
    process.exit(2);
  }
  const change = opt("--change") ?? findChange(root, git(root, "branch", "--show-current"));
  const proposal = change && path.join(root, CHANGES, change, "proposal.md");
  const criteria = proposal && fs.existsSync(proposal) ? extractCriteria(fs.readFileSync(proposal, "utf-8")) : [];
  const taskList = change ? tasks(root, change) : [];
  const files = changedFiles(root, opt("--base-branch"));
  if (args.includes("--json")) console.log(JSON.stringify({ change, criteria, tasks: taskList, files }, null, 2));
  else {
    console.log(change ? `change: ${CHANGES}/${change}` : "change: none found for this branch — use the GitHub issue or the criteria stated inline");
    criteria.forEach((c, i) => console.log(`${i + 1}. ${c.text}`));
    if (change && !criteria.length) console.log("no `- [ ]` acceptance criteria in proposal.md");
    const open = taskList.filter((t) => !t.done);
    if (change) console.log(`tasks: ${taskList.length - open.length}/${taskList.length} done${open.length ? `, open: ${open.map((t) => `${t.sourcePath}:${t.line}`).join(", ")}` : ""}`);
    console.log(`changed files (${files.length}): ${files.join(", ") || "none"}`);
  }
  process.exit(criteria.length ? 0 : 1);
}
