#!/usr/bin/env node
// Deterministic token extraction: CSS custom properties (light, dark, @theme), fonts and design libraries,
// each with SOURCE_FILE:LINE, plus a diff against an existing DESIGN.md front matter.
// The agent names roles, writes the body and Do's/Don'ts; it doesn't re-grep what this table already holds.
// Usage: node extract-tokens.mjs [--cwd <dir>] [--compare <DESIGN.md>] [--json]
// Exit: 0 printed · 2 usage error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseYaml } from "./validate-design-md.mjs";

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", "storybook-static", "coverage", "out"]);
const STYLE_RE = /\.(css|scss|sass|less|pcss)$/;
const SOURCE_RE = /\.(css|scss|tsx?|jsx?|mjs|html|vue|svelte)$/;
const COLOR_VALUE = /^(#[0-9a-f]{3,8}|(rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(.+\))$/i;
const LIBRARIES = /^(@radix-ui\/|@mui\/|@headlessui\/|@chakra-ui\/|@mantine\/|vuetify$|class-variance-authority$|tailwind-merge$|clsx$|lucide-|@heroicons\/|next-themes$|tailwindcss$|styled-components$|@emotion\/|@vanilla-extract\/)/;

/** Every custom property declared in style files: {name, value, scope, group, source}. */
export function cssVars(root) {
  const vars = [];
  for (const file of walk(root).filter((f) => STYLE_RE.test(f))) {
    const text = fs.readFileSync(file, "utf-8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
    // Innermost blocks only: "@layer base { :root { ... } }" matches ":root" with its declarations.
    for (const block of text.matchAll(/([^{};]*)\{([^{}]*)\}/g)) {
      const selector = block[1].trim();
      const scope = /@theme/.test(selector) ? "theme" : /\.dark\b|dark["'\]]/.test(selector) ? "dark" : /:root|^html$/.test(selector) ? "light" : selector;
      for (const decl of block[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);?/g)) {
        const offset = block.index + block[1].length + 1 + decl.index;
        vars.push({ name: decl[1], value: decl[2].trim(), scope, group: group(decl[1], decl[2].trim()), source: `${path.relative(root, file)}:${text.slice(0, offset).split("\n").length}` });
      }
    }
  }
  return vars;
}

const group = (name, value) =>
  /^--(colors?-|color$)/.test(name) || COLOR_VALUE.test(value) ? "colors"
  : /radius|rounded/.test(name) ? "rounded"
  : /font|text-|leading|tracking/.test(name) ? "typography"
  : /spacing|space|gap/.test(name) ? "spacing"
  : /shadow|elevation/.test(name) ? "elevation"
  : "other";

/** Fonts loaded through next/font, Google Fonts links, @font-face and @fontsource packages. */
export function fonts(root, deps = {}) {
  const found = [];
  for (const file of walk(root).filter((f) => SOURCE_RE.test(f))) {
    const lines = fs.readFileSync(file, "utf-8").split("\n");
    lines.forEach((l, i) => {
      const where = `${path.relative(root, file)}:${i + 1}`;
      const next = l.match(/import\s*\{([^}]+)\}\s*from\s*["']next\/font\/(google|local)["']/);
      if (next) for (const n of next[1].split(",")) found.push({ family: n.trim().replace(/_/g, " "), via: `next/font/${next[2]}`, source: where });
      for (const g of l.matchAll(/fonts\.googleapis\.com\/css2?\?[^"')\s]*family=([^&:"')\s]+)/g)) found.push({ family: decodeURIComponent(g[1]).replace(/\+/g, " "), via: "Google Fonts", source: where });
      const face = l.match(/font-family\s*:\s*["']([^"']+)["']/);
      if (face && lines.slice(Math.max(0, i - 3), i + 1).join(" ").includes("@font-face")) found.push({ family: face[1], via: "@font-face", source: where });
    });
  }
  for (const dep of Object.keys(deps).filter((d) => d.startsWith("@fontsource"))) found.push({ family: dep.split("/")[1], via: dep, source: "package.json" });
  return found;
}

/** Differences between DESIGN.md front matter and the source, classified as the update rules name them. */
export function compare(vars, designMdText) {
  const fm = designMdText.match(/^---\n([\s\S]*?)\n---/)?.[1];
  if (!fm) return [{ token: "DESIGN.md", class: "off-format", detail: "no YAML front matter" }];
  const { data } = parseYaml(fm);
  const light = new Map(vars.filter((v) => v.scope === "light" || v.scope === "theme").map((v) => [v.name, v]));
  const all = new Set(vars.map((v) => v.name));
  const diffs = [];
  const seen = new Set();
  for (const [grp, prefixes] of [["colors", ["--", "--color-"]], ["rounded", ["--radius-", "--rounded-"]]]) {
    for (const [key, value] of Object.entries(data[grp] ?? {})) {
      const token = `${grp}.${key}`;
      const ref = String(value).match(/^var\((--[\w-]+)\)$/)?.[1];
      const src = prefixes.map((p) => light.get(p + key)).find(Boolean);
      if (src) seen.add(src.name);
      if (ref) { seen.add(ref); if (!all.has(ref)) diffs.push({ token, class: "unconfirmed", detail: `${ref} is not declared in any style file` }); }
      else if (!src) diffs.push({ token, class: "unconfirmed", detail: `no ${prefixes.map((p) => p + key).join(" / ")} in source` });
      else if (norm(src.value) !== norm(value) && !/^var\(/.test(src.value)) diffs.push({ token, class: "stale", detail: `DESIGN.md ${value} · source ${src.value} (${src.source})` });
    }
  }
  for (const v of light.values()) {
    if (!seen.has(v.name) && (v.group === "colors" || v.group === "rounded")) diffs.push({ token: v.name, class: "new", detail: `${v.value} (${v.source}) is not in DESIGN.md` });
  }
  return diffs;
}

const norm = (v) => String(v).toLowerCase().replace(/\s+/g, "");

/** @param {string} root */
export function extract(root) {
  const pkg = readJson(path.join(root, "package.json")) ?? {};
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const tailwindConfig = fs.readdirSync(root).find((f) => /^tailwind\.config\./.test(f)) ?? null;
  return {
    vars: cssVars(root),
    fonts: fonts(root, deps),
    libraries: Object.entries(deps).filter(([d]) => LIBRARIES.test(d)).map(([d, v]) => `${d}@${v}`),
    tailwind: deps.tailwindcss ? { version: deps.tailwindcss, config: tailwindConfig } : null,
  };
}

function walk(dir) {
  let out = [];
  for (const e of entries(dir)) {
    if (SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
    const full = path.join(dir, e.name);
    out = out.concat(e.isDirectory() ? walk(full) : [full]);
  }
  return out;
}
const entries = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf-8")); } catch { return null; } };

export function formatReport(r, diffs) {
  const lines = [
    `tailwind: ${r.tailwind ? `${r.tailwind.version}${r.tailwind.config ? ` (${r.tailwind.config}: read its theme by hand)` : " (CSS-first, no config file)"}` : "not used"}`,
    `libraries: ${r.libraries.join(", ") || "none"}`,
    "",
    "| TOKEN | VALUE | SCOPE | GROUP | SOURCE_FILE:LINE |",
    "| --- | --- | --- | --- | --- |",
    ...(r.vars.length ? r.vars.map((v) => `| ${v.name} | ${v.value} | ${v.scope} | ${v.group} | ${v.source} |`) : ["| (no custom properties) | | | | |"]),
    "",
    "| FONT | VIA | SOURCE |",
    "| --- | --- | --- |",
    ...(r.fonts.length ? r.fonts.map((f) => `| ${f.family} | ${f.via} | ${f.source} |`) : ["| (none found) | | |"]),
  ];
  if (diffs) lines.push("", "| DESIGN.md TOKEN | CLASS | DETAIL |", "| --- | --- | --- |", ...(diffs.length ? diffs.map((d) => `| ${d.token} | ${d.class} | ${d.detail} |`) : ["| (in sync) | | |"]));
  return lines.join("\n");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const root = path.resolve(opt("--cwd") ?? process.cwd());
  const designMd = opt("--compare");
  if (designMd !== undefined && !fs.existsSync(path.resolve(root, designMd))) {
    process.stderr.write(`no such file: ${designMd}\nUsage: node extract-tokens.mjs [--cwd <dir>] [--compare <DESIGN.md>] [--json]\n`);
    process.exit(2);
  }
  const r = extract(root);
  const diffs = designMd ? compare(r.vars, fs.readFileSync(path.resolve(root, designMd), "utf-8")) : undefined;
  process.stdout.write(`${args.includes("--json") ? JSON.stringify({ ...r, diffs }, null, 2) : formatReport(r, diffs)}\n`);
}
