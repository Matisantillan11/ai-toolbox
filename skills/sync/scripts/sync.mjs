#!/usr/bin/env node
// Deterministic sync of a finished change: applies its delta specs to the living specs (docs/specs/<capability>/spec.md)
// and moves docs/changes/<name>/ to docs/completed/<name>/. All or nothing: any conflict writes nothing.
// Usage: node sync.mjs <name> [--cwd <dir>] [--dir <docs dir>] [--dry-run]
// Exit: 0 synced · 1 refused (open tasks, conflicts, already completed) · 2 usage error or no such change.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DELTA_SECTIONS, changePath, deltaSpecs, kebab, listChanges, requirements, section, tasks } from "../../propose/scripts/change.mjs";

/** Bounds of `### Requirement: <name>` in a living spec: up to the next `###` or higher heading. */
function findBlock(text, name) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.trim() === `### Requirement: ${name}`);
  if (start === -1) return null;
  let end = lines.findIndex((l, i) => i > start && /^#{1,3}\s/.test(l));
  if (end === -1) end = lines.length;
  return { lines, start, end };
}

const block = (r) => `### Requirement: ${r.name}\n${r.body.replace(/\s+$/, "")}\n`;

/** The living spec after one delta, or the conflicts that stop the sync. */
export function applyDelta(living, delta, capability) {
  let text = living ?? `# ${capability}\n\n## Requirements\n`;
  const conflicts = [];
  const [added, modified, removed] = DELTA_SECTIONS.map((s) => requirements(section(delta, `${s} Requirements`)));
  for (const r of removed) {
    const b = findBlock(text, r.name);
    if (!b) conflicts.push(`${capability}: REMOVED requirement not in the living spec: ${r.name}`);
    else text = [...b.lines.slice(0, b.start), ...b.lines.slice(b.end)].join("\n");
  }
  for (const r of modified) {
    const b = findBlock(text, r.name);
    if (!b) conflicts.push(`${capability}: MODIFIED requirement not in the living spec: ${r.name}`);
    else text = [...b.lines.slice(0, b.start), ...block(r).split("\n"), ...b.lines.slice(b.end)].join("\n");
  }
  for (const r of added) {
    if (findBlock(text, r.name)) conflicts.push(`${capability}: ADDED requirement already in the living spec: ${r.name}`);
    else text = `${text.replace(/\s+$/, "")}\n\n${block(r)}`;
  }
  return { text: `${text.replace(/\n{3,}/g, "\n\n").replace(/\s+$/, "")}\n`, conflicts };
}

/** Plans the sync; writes only when there is nothing to refuse and `dryRun` is off. */
export function sync(root, name, { dir = "docs", dryRun = false } = {}) {
  const { path: rel } = changePath(root, name, { dir });
  const abs = path.join(root, rel);
  const target = path.join(dir, "completed", name);
  const refused = [];
  const open = tasks(root, name, { dir }).filter((t) => !t.done);
  for (const t of open) refused.push(`open task ${t.sourcePath}:${t.line}  ${t.text}`);
  if (fs.existsSync(path.join(root, target))) refused.push(`${target} already exists`);
  const writes = [];
  for (const d of deltaSpecs(abs)) {
    const specFile = path.join(dir, "specs", d.capability, "spec.md");
    const living = fs.existsSync(path.join(root, specFile)) ? fs.readFileSync(path.join(root, specFile), "utf-8") : null;
    const r = applyDelta(living, fs.readFileSync(path.join(abs, d.rel), "utf-8"), d.capability);
    refused.push(...r.conflicts);
    writes.push({ file: specFile, text: r.text, created: living === null });
  }
  if (!refused.length && !dryRun) {
    for (const w of writes) {
      fs.mkdirSync(path.dirname(path.join(root, w.file)), { recursive: true });
      fs.writeFileSync(path.join(root, w.file), w.text);
    }
    fs.mkdirSync(path.dirname(path.join(root, target)), { recursive: true });
    fs.renameSync(abs, path.join(root, target));
  }
  return { refused, specs: writes.map((w) => `${w.file}${w.created ? " (new)" : ""}`), moved: refused.length ? null : `${rel} → ${target}` };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const [name, ...rest] = process.argv.slice(2);
  const opt = (flag) => (rest.includes(flag) ? rest[rest.indexOf(flag) + 1] : undefined);
  const root = path.resolve(opt("--cwd") ?? process.cwd());
  const dir = opt("--dir") ?? "docs";
  if (!name || !kebab(name)) {
    process.stderr.write("Usage: node sync.mjs <kebab-case-name> [--cwd <dir>] [--dir <docs dir>] [--dry-run]\n");
    process.exit(2);
  }
  if (!changePath(root, name, { dir }).exists) {
    process.stderr.write(`no change ${path.join(dir, "changes", name)}/ · open changes: ${listChanges(root, { dir }).join(", ") || "none"}\n`);
    process.exit(2);
  }
  const dryRun = rest.includes("--dry-run");
  const r = sync(root, name, { dir, dryRun });
  if (r.refused.length) {
    process.stdout.write(`sync refused, nothing written:\n${r.refused.map((p) => `- ${p}`).join("\n")}\n`);
    process.exit(1);
  }
  process.stdout.write(`${dryRun ? "would sync" : "synced"}: ${r.specs.join(", ") || "no delta specs"}\n${dryRun ? "would move" : "moved"}: ${r.moved}\n`);
}
