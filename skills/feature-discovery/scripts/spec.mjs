#!/usr/bin/env node
// Deterministic spec helpers: where the spec goes, and whether its requirements are testable as written.
// The agent runs the interview and writes the spec; this script decides the path and lints the result.
// Usage: node spec.mjs path <slug> [--cwd <dir>] [--dir <specs dir>] [--date YYYY-MM-DD]
//        node spec.mjs check <file>
// Exit: 0 ok · 1 spec has gaps · 2 usage error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REQUIRED = ["Summary", "Problem", "Functional requirements", "Acceptance criteria"];
// Words that make a requirement untestable unless a number pins them down ("fast" → "< 200ms p95").
const VAGUE = /\b(works? well|fast|quick(ly)?|user[- ]friendly|intuitive|easy|simple|robust|scalable|seamless(ly)?|efficient(ly)?|appropriate(ly)?|as needed|etc\.?|and\/or)\b/i;

/** An existing spec for the slug (updated instead of duplicated), else a new dated path. */
export function specPath(root, slug, { dir = "docs/specs", date = new Date().toISOString().slice(0, 10) } = {}) {
  const clean = slug.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const abs = path.join(root, dir);
  const existing = fs.existsSync(abs) ? fs.readdirSync(abs).find((f) => f.replace(/^\d{4}-\d{2}-\d{2}-/, "") === `${clean}.md`) : undefined;
  return { path: path.join(dir, existing ?? `${date}-${clean}.md`), exists: Boolean(existing) };
}

/** Gaps that would let a requirement reach planning untestable. Empty means ready for plan-expert. */
export function checkSpec(text) {
  const problems = [];
  const headings = [...text.matchAll(/^#{2,3}\s+(.+?)\s*$/gm)].map((m) => m[1].toLowerCase());
  for (const s of REQUIRED) if (!headings.some((h) => h.startsWith(s.toLowerCase()))) problems.push(`missing section: ${s}`);
  for (const prefix of ["FR", "BR"]) {
    const ids = [...text.matchAll(new RegExp(`\\b${prefix}-(\\d+)\\b`, "g"))].map((m) => m[0]);
    const defined = [...text.matchAll(new RegExp(`^\\s*(?:[-*]\\s*)?\\**${prefix}-(\\d+)\\b`, "gm"))].map((m) => `${prefix}-${m[1]}`);
    for (const id of new Set(defined.filter((d, i) => defined.indexOf(d) !== i))) problems.push(`duplicate id: ${id}`);
    for (const id of new Set(ids.filter((i) => !defined.includes(i)))) problems.push(`referenced but not defined: ${id}`);
  }
  if (!/^\s*(?:[-*]\s*)?\**FR-\d+/m.test(text) && headings.some((h) => h.startsWith("functional requirements"))) problems.push("functional requirements have no FR-NN ids");
  // Requirement lines only: an FR/BR/NFR id or an acceptance checkbox.
  for (const line of text.split("\n").filter((l) => /^\s*[-*]\s*(\[[ x]\]|\**(FR|BR|NFR)-\d+)/.test(l))) {
    const req = line.replace(/\b(?:FR|BR|NFR)-\d+/g, "");
    if (VAGUE.test(req) && !/\d/.test(req)) problems.push(`vague, add a number or a concrete rule: ${line.trim()}`);
  }
  return problems;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const [cmd, arg, ...rest] = process.argv.slice(2);
  const opt = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
  if (cmd === "path" && arg) {
    const r = specPath(path.resolve(opt("--cwd") ?? process.cwd()), arg, { dir: opt("--dir"), date: opt("--date") });
    process.stdout.write(`${r.path}${r.exists ? " (exists: update it)" : ""}\n`);
  } else if (cmd === "check" && arg && fs.existsSync(arg)) {
    const problems = checkSpec(fs.readFileSync(arg, "utf-8"));
    process.stdout.write(problems.length ? `spec has gaps:\n${problems.map((p) => `- ${p}`).join("\n")}\n` : "spec ready for plan-expert\n");
    process.exit(problems.length ? 1 : 0);
  } else {
    process.stderr.write("Usage: node spec.mjs path <slug> [--dir <specs dir>] | node spec.mjs check <file>\n");
    process.exit(2);
  }
}
