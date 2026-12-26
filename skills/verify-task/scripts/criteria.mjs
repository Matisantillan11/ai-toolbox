#!/usr/bin/env node
// Deterministic inputs for the acceptance-criteria step: which plan belongs to this branch, its criteria as
// a numbered list, and the files the change touched. The agent judges each criterion against the code.
// Usage: node criteria.mjs [--cwd <dir>] [--plan <file>] [--base-branch <base>] [--json]
// Exit: 0 criteria found · 1 no plan or no criteria (use the issue or inline criteria) · 2 not a git repo.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PLAN_DIRS = ["docs/plans", "docs/specs"];
const git = (cwd, ...args) => { const r = spawnSync("git", args, { cwd, encoding: "utf-8" }); return r.status === 0 ? r.stdout.trim() : null; };

/** The plan whose slug matches the branch (`fix/login-redirect` → `*-login-redirect.md`), else the newest changed plan. */
export function findPlan(root, branch) {
  const slug = (branch ?? "").split("/").pop().replace(/^\d+-/, "");
  const plans = PLAN_DIRS.flatMap((d) => (fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith(".md")).map((f) => `${d}/${f}`) : []));
  const bySlug = slug && plans.find((p) => path.basename(p, ".md").replace(/^\d{4}-\d{2}-\d{2}-/, "") === slug);
  if (bySlug) return bySlug;
  const changed = new Set((git(root, "status", "--porcelain") ?? "").split("\n").map((l) => l.slice(3)));
  return plans.filter((p) => changed.has(p)).sort().pop() ?? null;
}

/** `- [ ]` / `- [x]` items under every "Acceptance criteria" heading (plan level and per subtask). */
export function extractCriteria(text) {
  const out = [];
  let inside = false;
  let level = 0;
  let labelIndent = -1; // set for a bold "Acceptance criteria:" label inside a subtask
  for (const line of text.split("\n")) {
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { if (/acceptance criteria/i.test(h[2])) { inside = true; level = h[1].length; labelIndent = -1; } else if (h[1].length <= level) inside = false; continue; }
    const label = line.match(/^(\s*)\**acceptance criteria:?\**:?\s*$/i);
    if (label) { inside = true; level = 7; labelIndent = label[1].length; continue; }
    const item = line.match(/^(\s*)- \[([ x])\]\s+(.+)$/);
    if (!inside || !item) continue;
    if (labelIndent >= 0 && item[1].length < labelIndent) { inside = false; continue; } // next subtask, not a criterion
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
  const plan = opt("--plan") ?? findPlan(root, git(root, "branch", "--show-current"));
  const criteria = plan && fs.existsSync(path.resolve(root, plan)) ? extractCriteria(fs.readFileSync(path.resolve(root, plan), "utf-8")) : [];
  const files = changedFiles(root, opt("--base-branch"));
  if (args.includes("--json")) console.log(JSON.stringify({ plan, criteria, files }, null, 2));
  else {
    console.log(plan ? `plan: ${plan}` : "plan: none found for this branch — use the GitHub issue or the criteria stated inline");
    criteria.forEach((c, i) => console.log(`${i + 1}. ${c.text}`));
    if (plan && !criteria.length) console.log("no `- [ ]` acceptance criteria in the plan");
    console.log(`changed files (${files.length}): ${files.join(", ") || "none"}`);
  }
  process.exit(criteria.length ? 0 : 1);
}
