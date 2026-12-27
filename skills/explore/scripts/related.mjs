#!/usr/bin/env node
// Deterministic context lookup for explore: which living specs, completed changes, open changes and code files
// relate to the request's terms, in one call instead of a Grep/Glob loop. The agent reads what it lists.
// Usage: node related.mjs <term> [term...] [--cwd <dir>] [--dir <docs dir>] [--json]
// Exit: 0 printed · 2 usage error.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MAX_FILES = 15;
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf-8") : "");
const dirsIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() : []);

/** Terms that appear in `text`, case-insensitive. */
const hits = (text, terms) => terms.filter((t) => text.toLowerCase().includes(t.toLowerCase()));

/** Living specs (`<docs>/specs/<capability>/spec.md`) and changes (`changes/`, `completed/`) whose text mentions a term. */
export function relatedDocs(root, terms, docs = "docs") {
  const specs = dirsIn(path.join(root, docs, "specs")).flatMap((cap) => {
    const text = read(path.join(root, docs, "specs", cap, "spec.md"));
    const matched = hits(`${cap}\n${text}`, terms);
    const requirements = [...text.matchAll(/^### Requirement:\s*(.+)$/gm)].map((m) => m[1]).filter((r) => hits(r, terms).length);
    return matched.length ? [{ path: path.posix.join(docs, "specs", cap, "spec.md"), matched, requirements }] : [];
  });
  const changes = (kind) => dirsIn(path.join(root, docs, kind)).flatMap((name) => {
    const dir = path.join(root, docs, kind, name);
    const text = ["proposal.md", "design.md", "tasks.md"].map((f) => read(path.join(dir, f))).join("\n");
    const matched = hits(`${name}\n${text}`, terms);
    const title = read(path.join(dir, "proposal.md")).match(/^#\s+(.+)$/m)?.[1] ?? name;
    return matched.length ? [{ path: path.posix.join(docs, kind, name), title, matched }] : [];
  });
  return { specs, open: changes("changes"), completed: changes("completed") };
}

/** Tracked code files that mention a term, most matching terms first; docs folders are left to relatedDocs. */
export function relatedCode(root, terms, docs = "docs") {
  const counts = new Map();
  for (const term of terms) {
    const r = spawnSync("git", ["grep", "-l", "-i", "-F", "-e", term, "--", ".", `:!${docs}`, ":!*.lock", ":!*lock.yaml", ":!*lock.json"], { cwd: root, encoding: "utf-8" });
    for (const file of (r.stdout ?? "").split("\n").filter(Boolean)) counts.set(file, [...(counts.get(file) ?? []), term]);
  }
  return [...counts].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, MAX_FILES).map(([file, matched]) => ({ file, matched }));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const values = new Set(["--cwd", "--dir"].map(opt));
  const terms = args.filter((a, i) => !a.startsWith("--") && !(values.has(a) && args[i - 1]?.startsWith("--")));
  const root = path.resolve(opt("--cwd") ?? process.cwd());
  if (!terms.length || !fs.existsSync(root)) {
    process.stderr.write("Usage: node related.mjs <term> [term...] [--cwd <dir>] [--dir <docs dir>] [--json]\n");
    process.exit(2);
  }
  const docs = opt("--dir") ?? "docs";
  const r = { ...relatedDocs(root, terms, docs), code: relatedCode(root, terms, docs) };
  if (args.includes("--json")) process.stdout.write(`${JSON.stringify(r, null, 2)}\n`);
  else {
    const section = (title, items, line) => `${title} (${items.length}):\n${items.map((x) => `  ${line(x)}`).join("\n") || "  none"}`;
    process.stdout.write(`${[
      section("living specs", r.specs, (s) => `${s.path}  [${s.matched.join(", ")}]${s.requirements.length ? `  requirements: ${s.requirements.join("; ")}` : ""}`),
      section("open changes, may overlap", r.open, (c) => `${c.path}  ${c.title}  [${c.matched.join(", ")}]`),
      section("completed changes", r.completed, (c) => `${c.path}  ${c.title}  [${c.matched.join(", ")}]`),
      section(`code (top ${MAX_FILES})`, r.code, (c) => `${c.file}  [${c.matched.join(", ")}]`),
    ].join("\n")}\n`);
  }
}
