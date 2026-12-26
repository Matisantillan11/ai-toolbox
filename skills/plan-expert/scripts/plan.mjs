#!/usr/bin/env node
// Deterministic plan helpers: where the plan file goes, and whether a written plan is complete.
// The agent writes the plan; this script decides the path and checks the structure verify-task relies on.
// Usage: node plan.mjs path <slug> [--cwd <dir>] [--dir <plans dir>] [--date YYYY-MM-DD]
//        node plan.mjs check <file>
// Exit: 0 ok · 1 plan incomplete · 2 usage error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SECTIONS = ["Overview", "Architecture", "Data model / Interface contracts", "Security & validation", "Acceptance criteria", "Out of scope", "Testing strategy"];
const MAX_SUBTASKS = 10;

/** An existing plan for the slug (reused instead of adding a second), else a new dated path. */
export function planPath(root, slug, { dir = "docs/plans", date = new Date().toISOString().slice(0, 10) } = {}) {
  const clean = slug.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const abs = path.join(root, dir);
  const existing = fs.existsSync(abs) ? fs.readdirSync(abs).find((f) => f.endsWith(".md") && f.replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/\.md$/, "") === clean) : undefined;
  return { path: path.join(dir, existing ?? `${date}-${clean}.md`), exists: Boolean(existing) };
}

/** Problems that would keep the plan from being reviewed or verified. Empty means complete. */
export function checkPlan(text) {
  const problems = [];
  const headings = [...text.matchAll(/^#{2,3}\s+(.+?)\s*$/gm)].map((m) => m[1].toLowerCase());
  for (const s of SECTIONS) if (!headings.some((h) => h.startsWith(s.toLowerCase()))) problems.push(`missing section: ${s} (write N/A if it doesn't apply)`);
  if (!/^(source|issue|spec|request)\s*:/im.test(text.split("\n").slice(0, 8).join("\n")) && !/^\*\*(source|issue|spec|request)\*\*/im.test(text)) problems.push("no Source: line near the top");
  const criteria = section(text, "Acceptance criteria");
  if (criteria !== null && !/^\s*- \[[ x]\] \S/m.test(criteria)) problems.push("acceptance criteria are not `- [ ]` items");
  for (const m of text.matchAll(/⚠️ Clarify:[^\n]*/g)) problems.push(`unresolved: ${m[0]}`);
  const subtasks = section(text, "Subtasks");
  const count = subtasks ? (subtasks.match(/^- \[[ x]\]/gm) ?? []).length : 0;
  if (count > MAX_SUBTASKS) problems.push(`${count} subtasks: more than ${MAX_SUBTASKS} suggests splitting the work`);
  return problems;
}

/** Body of the first heading that starts with `name`, up to the next heading of the same or higher level. */
function section(text, name) {
  const m = text.match(new RegExp(`^(#{2,3})\\s+${name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}[^\\n]*\\n`, "im"));
  if (!m) return null;
  const rest = text.slice(m.index + m[0].length);
  const end = rest.search(new RegExp(`^#{1,${m[1].length}}\\s`, "m"));
  return end === -1 ? rest : rest.slice(0, end);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const [cmd, arg, ...rest] = process.argv.slice(2);
  const opt = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
  if (cmd === "path" && arg) {
    const r = planPath(path.resolve(opt("--cwd") ?? process.cwd()), arg, { dir: opt("--dir"), date: opt("--date") });
    process.stdout.write(`${r.path}${r.exists ? " (exists: update it)" : ""}\n`);
  } else if (cmd === "check" && arg && fs.existsSync(arg)) {
    const problems = checkPlan(fs.readFileSync(arg, "utf-8"));
    process.stdout.write(problems.length ? `plan incomplete:\n${problems.map((p) => `- ${p}`).join("\n")}\n` : "plan complete\n");
    process.exit(problems.length ? 1 : 0);
  } else {
    process.stderr.write("Usage: node plan.mjs path <slug> [--dir <plans dir>] | node plan.mjs check <file>\n");
    process.exit(2);
  }
}
