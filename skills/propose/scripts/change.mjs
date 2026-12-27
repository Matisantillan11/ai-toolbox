#!/usr/bin/env node
// Deterministic helpers for a change folder (docs/changes/<name>/): where it goes, whether its artifacts are
// complete, and which tasks are still open. The agent writes the artifacts; this script decides and checks.
// Usage: node change.mjs path <name> [--cwd <dir>] [--dir <docs dir>]
//        node change.mjs check <name> [--cwd <dir>] [--dir <docs dir>]
//        node change.mjs tasks <name> [--cwd <dir>] [--dir <docs dir>] [--json]
// Exit: 0 ok (check: complete · tasks: listed) · 1 change has gaps · 2 usage error or no such change.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PROPOSAL_SECTIONS = ["Why", "Context", "Scope", "Impact", "Acceptance criteria"];
export const DESIGN_SECTIONS = ["Architecture", "Data model / Interface contracts", "Security & validation", "Performance", "Rollback & rollout", "Testing strategy"];
// A high-impact change can't leave these as N/A.
const HIGH_REQUIRED = ["Security & validation", "Rollback & rollout"];
export const DELTA_SECTIONS = ["ADDED", "MODIFIED", "REMOVED"];
// Words that make a requirement untestable unless a number pins them down ("fast" → "< 200ms p95").
const VAGUE = /\b(works? well|fast|quick(ly)?|user[- ]friendly|intuitive|easy|simple|robust|scalable|seamless(ly)?|efficient(ly)?|appropriate(ly)?|as needed|etc\.?|and\/or)\b/i;

export const kebab = (name) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);

/** docs/changes/<name> relative to the project root, and whether it exists. */
export function changePath(root, name, { dir = "docs" } = {}) {
  const rel = path.join(dir, "changes", name);
  return { path: rel, exists: fs.existsSync(path.join(root, rel)) };
}

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : null);
const headings = (text) => [...text.matchAll(/^#{2,3}\s+(.+?)\s*$/gm)].map((m) => m[1].toLowerCase());

/** Body of the first `##`/`###` heading that starts with `name`, up to the next heading of the same or higher level. */
export function section(text, name) {
  const m = text.match(new RegExp(`^(#{2,3})\\s+${name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}[^\\n]*\\n`, "im"));
  if (!m) return null;
  const rest = text.slice(m.index + m[0].length);
  const end = rest.search(new RegExp(`^#{1,${m[1].length}}\\s`, "m"));
  return end === -1 ? rest : rest.slice(0, end);
}

/** `Tier: low|medium|high` under the proposal's Impact section. */
export function tierOf(proposal) {
  return (section(proposal ?? "", "Impact") ?? "").match(/tier\**\s*:\**\s*(low|medium|high)\b/i)?.[1].toLowerCase() ?? null;
}

/** Task files: tasks.md plus tasks/*.md, so a change can split its tasks. */
function taskFiles(abs) {
  const extra = fs.existsSync(path.join(abs, "tasks")) ? fs.readdirSync(path.join(abs, "tasks")).filter((f) => f.endsWith(".md")).sort().map((f) => path.join("tasks", f)) : [];
  return ["tasks.md", ...extra].filter((f) => fs.existsSync(path.join(abs, f)));
}

/** Every `- [ ]` / `- [x]` task with its file (relative to root) and one-based line. */
export function tasks(root, name, opts) {
  const { path: rel } = changePath(root, name, opts);
  const abs = path.join(root, rel);
  return taskFiles(abs).flatMap((f) =>
    fs.readFileSync(path.join(abs, f), "utf-8").split("\n").flatMap((line, i) => {
      const m = line.match(/^\s*- \[([ x])\]\s+(.+)$/);
      return m ? [{ sourcePath: path.join(rel, f), line: i + 1, text: m[2].trim(), done: m[1] === "x" }] : [];
    }),
  );
}

/** `### Requirement: <name>` blocks of a delta section: name, body. */
export function requirements(body) {
  return [...(body ?? "").matchAll(/^### Requirement:\s*(.+?)\s*\n([\s\S]*?)(?=^### |(?![\s\S]))/gm)].map((m) => ({ name: m[1], body: m[2] }));
}

/** Delta spec files under specs/<capability>/spec.md: capability, path relative to the change. */
export function deltaSpecs(abs) {
  const dir = path.join(abs, "specs");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, "spec.md"))).map((d) => ({ capability: d.name, rel: path.join("specs", d.name, "spec.md") }));
}

/** Gaps in one delta spec: delta-only, each requirement named once, ADDED/MODIFIED with a scenario. */
export function checkDelta(text, rel) {
  const problems = [];
  const sections = DELTA_SECTIONS.map((s) => [s, section(text, `${s} Requirements`)]).filter(([, body]) => body !== null);
  if (!sections.length) problems.push(`${rel}: no ## ADDED / MODIFIED / REMOVED Requirements section`);
  const inDelta = sections.reduce((n, [, body]) => n + requirements(body).length, 0);
  if ((text.match(/^### Requirement:/gm) ?? []).length > inDelta) problems.push(`${rel}: requirements outside a delta section (a delta holds only the changes)`);
  const seen = new Set();
  for (const [kind, body] of sections) {
    for (const r of requirements(body)) {
      if (seen.has(r.name)) problems.push(`${rel}: requirement named twice: ${r.name}`);
      seen.add(r.name);
      if (kind !== "REMOVED" && !/^#### Scenario:/m.test(r.body)) problems.push(`${rel}: ${kind} requirement without a #### Scenario: ${r.name}`);
    }
  }
  return problems;
}

/** Everything that would keep the change from being approved, applied or verified. Empty means complete. */
export function checkChange(root, name, opts) {
  const { path: rel, exists } = changePath(root, name, opts);
  if (!exists) return [`no change folder ${rel}`];
  const abs = path.join(root, rel);
  const problems = [];
  const proposal = read(path.join(abs, "proposal.md"));
  const design = read(path.join(abs, "design.md"));
  if (proposal === null) problems.push("missing proposal.md");
  else {
    for (const s of PROPOSAL_SECTIONS) if (!headings(proposal).some((h) => h.startsWith(s.toLowerCase()))) problems.push(`proposal.md: missing section ${s}`);
    if (!tierOf(proposal)) problems.push("proposal.md: Impact has no `Tier: low|medium|high` line");
    if (!/stack\**\s*:\**\s*(fullstack|backend|frontend)\b/i.test(section(proposal, "Impact") ?? "")) problems.push("proposal.md: Impact has no `Stack: fullstack|backend|frontend` line");
    const criteria = section(proposal, "Acceptance criteria");
    if (criteria !== null && !/^\s*- \[[ x]\] \S/m.test(criteria)) problems.push("proposal.md: acceptance criteria are not `- [ ]` items");
  }
  if (design === null) problems.push("missing design.md");
  else {
    for (const s of DESIGN_SECTIONS) if (!headings(design).some((h) => h.startsWith(s.toLowerCase()))) problems.push(`design.md: missing section ${s} (write N/A if it doesn't apply)`);
    if (tierOf(proposal) === "high") {
      for (const s of HIGH_REQUIRED) if (/^\s*N\/?A\b/i.test((section(design, s) ?? "").trim())) problems.push(`design.md: ${s} can't be N/A for a high-impact change`);
    }
  }
  if (!taskFiles(abs).length) problems.push("missing tasks.md");
  else if (!tasks(root, name, opts).length) problems.push("tasks.md: no `- [ ]` tasks");
  const deltas = deltaSpecs(abs);
  if (!deltas.length) problems.push("no delta spec under specs/<capability>/spec.md");
  for (const d of deltas) problems.push(...checkDelta(fs.readFileSync(path.join(abs, d.rel), "utf-8"), d.rel));
  const all = [["proposal.md", proposal], ["design.md", design], ...deltas.map((d) => [d.rel, read(path.join(abs, d.rel))])];
  for (const [file, text] of all.filter(([, t]) => t)) {
    for (const m of text.matchAll(/⚠️ Clarify:[^\n]*/g)) problems.push(`${file}: unresolved ${m[0]}`);
    // Requirement-like lines only: acceptance checkboxes and scenario steps.
    for (const line of text.split("\n").filter((l) => /^\s*[-*]\s*(\[[ x]\]|\**(WHEN|THEN|AND|GIVEN)\b)/.test(l))) {
      if (VAGUE.test(line) && !/\d/.test(line)) problems.push(`${file}: vague, add a number or a concrete rule: ${line.trim()}`);
    }
  }
  return problems;
}

/** Names of the open changes, for the "no such change" message. */
export function listChanges(root, { dir = "docs" } = {}) {
  const abs = path.join(root, dir, "changes");
  return fs.existsSync(abs) ? fs.readdirSync(abs, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() : [];
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const [cmd, name, ...rest] = process.argv.slice(2);
  const opt = (flag) => (rest.includes(flag) ? rest[rest.indexOf(flag) + 1] : undefined);
  const root = path.resolve(opt("--cwd") ?? process.cwd());
  const opts = { dir: opt("--dir") };
  if (!["path", "check", "tasks"].includes(cmd) || !name || !kebab(name)) {
    process.stderr.write("Usage: node change.mjs path|check|tasks <kebab-case-name> [--cwd <dir>] [--dir <docs dir>] [--json]\n");
    process.exit(2);
  }
  const c = changePath(root, name, opts);
  if (cmd === "path") {
    process.stdout.write(`${c.path}/${c.exists ? " (exists: update it)" : ""}\n`);
    process.exit(0);
  }
  if (!c.exists) {
    const open = listChanges(root, opts);
    process.stderr.write(`no change ${c.path}/ · open changes: ${open.join(", ") || "none"}\n`);
    process.exit(2);
  }
  if (cmd === "check") {
    const problems = checkChange(root, name, opts);
    process.stdout.write(problems.length ? `change has gaps:\n${problems.map((p) => `- ${p}`).join("\n")}\n` : `change ${name} complete: ready for apply\n`);
    process.exit(problems.length ? 1 : 0);
  }
  const list = tasks(root, name, opts);
  if (rest.includes("--json")) process.stdout.write(`${JSON.stringify(list, null, 2)}\n`);
  else {
    const open = list.filter((t) => !t.done);
    process.stdout.write(`tasks: ${list.length - open.length}/${list.length} done\n${open.map((t) => `${t.sourcePath}:${t.line}  ${t.text}`).join("\n")}${open.length ? "\n" : ""}`);
  }
}
