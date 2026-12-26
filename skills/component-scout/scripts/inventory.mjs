#!/usr/bin/env node
// Deterministic component inventory: one row per UI component folder and POC, read from the files.
// The agent quotes this table; it only judges what code cannot (fit for the request, duplicates, pattern).
// Usage: node inventory.mjs [--cwd <dir>] [--dir <ui dir>] [--json]
// Exit: 0 inventory printed · 2 no UI directory found or usage error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const UI_DIRS = ["components/ui", "src/components/ui", "app/components/ui"];
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", "storybook-static", "coverage"]);
const CODE_RE = /\.(tsx?|jsx?|mjs|vue|svelte)$/;
const MARKUP_RE = /\.(tsx|jsx|vue|svelte|html)$/;
// Native element → design-system folder names that replace it.
const NATIVE = { button: ["button"], input: ["input", "text-field", "textfield"], select: ["select"], textarea: ["textarea"], dialog: ["dialog", "modal"], table: ["table"] };

/** @param {string} root @param {string} [uiDir] */
export function inventory(root, uiDir) {
  const ui = uiDir ?? UI_DIRS.find((d) => isDir(path.join(root, d))) ?? null;
  const components = ui && isDir(path.join(root, ui)) ? units(path.join(root, ui)).map((u) => describe(root, u, false)) : [];
  const pocs = findPocDirs(root).flatMap((dir) => units(dir).map((u) => describe(root, u, true)));
  const design = fs.existsSync(path.join(root, "DESIGN.md")) ? (/^---\n[\s\S]*?\n---/.test(read(path.join(root, "DESIGN.md"))) ? "canonical" : "no front matter") : "missing";
  return { uiDir: ui, design, components, pocs, rawElements: ui ? rawElements(root, ui, components) : [] };
}

/** Native elements used outside the UI directory although the design system has a component for them. */
export function rawElements(root, ui, components) {
  const names = new Set(components.map((c) => c.name));
  const replacements = Object.entries(NATIVE).map(([tag, folders]) => [tag, folders.find((f) => names.has(f))]).filter(([, c]) => c);
  if (!replacements.length) return [];
  const uiAbs = path.join(root, ui);
  const hits = [];
  for (const file of walk(root).filter((f) => MARKUP_RE.test(f) && !f.startsWith(uiAbs + path.sep) && !/\.(stories|spec|test)\./.test(f))) {
    read(file).split("\n").forEach((text, i) => {
      for (const [tag, component] of replacements) if (new RegExp(`<${tag}[\\s>/]`).test(text)) hits.push({ file: `${path.relative(root, file)}:${i + 1}`, tag, component: components.find((c) => c.name === component).path });
    });
  }
  return hits;
}

/** Components in a directory: one per sub-folder, or one per file with its siblings (shadcn's flat `button.tsx`). */
function units(dir) {
  const folders = subdirs(dir).map((d) => ({ name: d, dir: path.join(dir, d), files: walk(path.join(dir, d)) }));
  const flat = entries(dir).filter((e) => e.isFile() && CODE_RE.test(e.name)).map((e) => e.name);
  const stems = [...new Set(flat.map((f) => f.replace(/\..*$/, "")))].filter((s) => s !== "index" && flat.some((f) => f.replace(/\..*$/, "") === s && !/\.(stories|spec|test)\./.test(f)));
  const files = stems.map((s) => ({ name: s, file: path.join(dir, flat.find((f) => f.replace(/\..*$/, "") === s && !/\.(stories|spec|test)\./.test(f))), files: flat.filter((f) => f.replace(/\..*$/, "") === s).map((f) => path.join(dir, f)) }));
  return [...folders, ...files].sort((a, b) => a.name.localeCompare(b.name));
}

/** One inventory row: variant axes, sub-parts, story and spec presence. */
function describe(root, unit, poc) {
  const { files } = unit;
  const sources = files.filter((f) => CODE_RE.test(f) && !/\.(stories|spec|test)\./.test(f));
  const text = sources.map(read).join("\n");
  const subParts = new Set();
  // createNamespaceComponent(Root, { Header, Body }) → Header, Body
  for (const [, members] of text.matchAll(/createNamespaceComponent\([^,]+,\s*\{([^}]*)\}/g)) {
    for (const m of members.split(",")) if (m.trim()) subParts.add(m.split(":")[0].trim());
  }
  for (const f of sources) if (/-core\b|Core\./.test(path.basename(f))) subParts.add(path.basename(f).replace(/\..*$/, ""));
  return {
    name: unit.name,
    path: unit.dir ? `${path.relative(root, unit.dir)}/` : path.relative(root, unit.file),
    poc,
    variantAxes: [...new Set(sources.filter((f) => /variants?\.constants\./.test(f) || /\bcva\(/.test(read(f))).flatMap((f) => variantKeys(read(f))))],
    subParts: [...subParts],
    story: files.some((f) => /\.stories\./.test(f)),
    spec: files.some((f) => /\.(spec|test)\./.test(f)),
  };
}

/** Top-level keys of every `variants: { ... }` object (cva) in a source file. */
export function variantKeys(src) {
  const keys = [];
  for (const m of src.matchAll(/\bvariants\s*:\s*\{/g)) {
    let depth = 1;
    let token = "";
    for (let i = m.index + m[0].length; i < src.length && depth > 0; i++) {
      const c = src[i];
      if (c === "{" || c === "}") { depth += c === "{" ? 1 : -1; token = ""; continue; }
      if (depth !== 1) continue;
      if (c === ":") {
        const key = token.trim().replace(/^["']|["']$/g, "");
        if (/^[\w-]+$/.test(key)) keys.push(key);
        token = "";
      } else if (c === ",") token = "";
      else token += c;
    }
  }
  return keys;
}

function findPocDirs(root, dir = root, depth = 0, out = []) {
  if (depth > 4) return out;
  for (const e of entries(dir)) {
    if (!e.isDirectory() || SKIP_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.name === "_pocs") out.push(full);
    else findPocDirs(root, full, depth + 1, out);
  }
  return out;
}

function walk(dir) {
  return entries(dir).flatMap((e) => (SKIP_DIRS.has(e.name) ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
const entries = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const subdirs = (dir) => entries(dir).filter((e) => e.isDirectory() && !SKIP_DIRS.has(e.name)).map((e) => e.name).sort();
const isDir = (p) => fs.existsSync(p) && fs.statSync(p).isDirectory();
const read = (f) => fs.readFileSync(f, "utf-8");

/** @param {ReturnType<typeof inventory>} inv */
export function formatReport(inv) {
  const row = (c) => `| ${c.name} | \`${c.path}\` | ${c.variantAxes.join(", ") || "-"} | ${c.subParts.join(", ") || "-"} | ${c.story ? "✅" : "❌"} | ${c.spec ? "✅" : "❌"} |`;
  const head = ["| Component | Path | Variant axes | Sub-parts | Story | Spec |", "| --- | --- | --- | --- | --- | --- |"];
  return [
    `UI directory: ${inv.uiDir ?? "not found"} · DESIGN.md: ${inv.design}`,
    "",
    ...head, ...(inv.components.length ? inv.components.map(row) : ["| (none) | | | | | |"]),
    "",
    `POCs: ${inv.pocs.length}`,
    ...(inv.pocs.length ? ["", ...head, ...inv.pocs.map(row)] : []),
    "",
    `Native elements outside ${inv.uiDir ?? "the UI dir"} with a design-system component: ${inv.rawElements.length}`,
    ...inv.rawElements.map((r) => `- \`${r.file}\` <${r.tag}> → \`${r.component}\``),
  ].join("\n");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const root = path.resolve(opt("--cwd") ?? process.cwd());
  const inv = inventory(root, opt("--dir"));
  process.stdout.write(`${args.includes("--json") ? JSON.stringify(inv, null, 2) : formatReport(inv)}\n`);
  process.exit(inv.uiDir && isDir(path.join(root, inv.uiDir)) ? 0 : 2);
}
