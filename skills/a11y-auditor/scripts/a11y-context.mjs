#!/usr/bin/env node
// Deterministic a11y context: which checklist applies (web / mobile, from dependencies) and the exact
// WCAG contrast ratio of every color / -foreground token pair, light and dark.
// The agent still judges contrast in context (text over images, states, real components).
// Usage: node a11y-context.mjs [--cwd <dir>] [--level A|AA|AAA] [--json]
// Exit: 0 no contrast failure at the level · 1 failures · 2 usage error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LEVELS = { A: null, AA: 4.5, AAA: 7 }; // 1.4.3 (AA) and 1.4.6 (AAA), normal-size text
const WEB = /^(react-dom|next|vue|nuxt|svelte|@sveltejs\/kit|astro|@angular\/core|solid-js|preact)$/;
const MOBILE = /^(react-native|expo)$/;

/** "web", "mobile", "web+mobile" or "unknown", from dependencies and native project files. */
export function detectStack(root) {
  const pkg = readJson(path.join(root, "package.json")) ?? {};
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  const top = entries(root).map((e) => e.name);
  const web = deps.some((d) => WEB.test(d)) || top.includes("index.html");
  const mobile = deps.some((d) => MOBILE.test(d)) || top.some((f) => /\.xcodeproj$|^Podfile$|^Package\.swift$/.test(f)) || fs.existsSync(path.join(root, "app/src/main/AndroidManifest.xml"));
  return web && mobile ? "web+mobile" : web ? "web" : mobile ? "mobile" : "unknown";
}

/** Linear sRGB [r, g, b] in 0..1 for hex, rgb(), hsl(), bare HSL triplets and oklch(); null otherwise. */
export function parseColor(value) {
  const v = value.trim().toLowerCase();
  const hex = v.match(/^#([0-9a-f]{3,8})$/)?.[1];
  if (hex && [3, 4, 6, 8].includes(hex.length)) {
    const full = hex.length <= 4 ? [...hex.slice(0, 3)].map((c) => c + c).join("") : hex.slice(0, 6);
    return [0, 2, 4].map((i) => toLinear(parseInt(full.slice(i, i + 2), 16) / 255));
  }
  const nums = (s) => s.split(/[\s,/]+/).filter(Boolean).map((n) => [parseFloat(n), n.endsWith("%")]);
  let m = v.match(/^rgba?\((.+)\)$/);
  if (m) return nums(m[1]).slice(0, 3).map(([n, pct]) => toLinear(pct ? n / 100 : n / 255));
  m = v.match(/^hsla?\((.+)\)$/) ?? v.match(/^(\d+(?:\.\d+)?(?:deg)?\s+\d+(?:\.\d+)?%\s+\d+(?:\.\d+)?%)$/);
  if (m) {
    const [[h], [s], [l]] = nums(m[1]);
    const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
    const f = (k) => { const x = (k + h / 30) % 12; return l / 100 - a * Math.max(-1, Math.min(x - 3, 9 - x, 1)); };
    return [f(0), f(8), f(4)].map(toLinear);
  }
  m = v.match(/^oklch\((.+)\)$/);
  if (m) {
    const [[L, lp], [C], [H]] = nums(m[1]);
    const l0 = lp ? L / 100 : L;
    const a = C * Math.cos((H * Math.PI) / 180);
    const b = C * Math.sin((H * Math.PI) / 180);
    const [l, mm, s] = [l0 + 0.3963377774 * a + 0.2158037573 * b, l0 - 0.1055613458 * a - 0.0638541728 * b, l0 - 0.0894841775 * a - 1.291485548 * b].map((x) => x ** 3);
    return [4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s].map((x) => Math.min(1, Math.max(0, x)));
  }
  return null;
}

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** Ratio for every `<name>` / `<name>-foreground` pair (and foreground on background) per scope. */
export function contrastPairs(vars) {
  // Per scope: tokens by role key (--primary and --color-primary are both "primary") and vars by name.
  const base = vars.filter((v) => v.scope === "light" || v.scope === "theme");
  const dark = vars.filter((v) => v.scope === "dark");
  const scopes = {};
  for (const [name, list] of [["light", base], ["dark", [...base, ...dark]]]) {
    if (name === "dark" && !dark.length) continue;
    const keys = new Map();
    const names = new Map();
    for (const v of list) {
      const key = v.name.replace(/^--(colors?-)?/, "");
      // @theme aliases (--color-primary: var(--primary)) never replace the value they point to.
      if (v.scope !== "theme" || !keys.has(key)) keys.set(key, v);
      if (v.scope !== "theme" || !names.has(v.name)) names.set(v.name, v);
    }
    scopes[name] = { keys, names };
  }
  const resolve = (v, names, depth = 0) => {
    const ref = v.value.match(/var\((--[\w-]+)\)/)?.[1];
    if (ref && depth < 5) { const next = names.get(ref); return next && next !== v ? resolve(next, names, depth + 1) : null; }
    return parseColor(v.value.replace(/^hsla?\((\d[^,)]*%)\)$/, "$1"));
  };
  const rows = [];
  for (const [scopeName, { keys: scope, names }] of Object.entries(scopes)) {
    const pairs = [...scope.keys()].filter((k) => k.endsWith("-foreground") && scope.has(k.replace(/-foreground$/, ""))).map((k) => [k.replace(/-foreground$/, ""), k]);
    if (scope.has("background") && scope.has("foreground")) pairs.unshift(["background", "foreground"]);
    for (const [bg, fg] of pairs) {
      const [a, b] = [resolve(scope.get(bg), names), resolve(scope.get(fg), names)];
      rows.push({ scope: scopeName, background: bg, foreground: fg, ratio: a && b ? Math.round(contrast(a, b) * 100) / 100 : null, source: scope.get(fg).source });
    }
  }
  return rows;
}

const entries = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf-8")); } catch { return null; } };

export function formatReport({ stack, level, rows, tokens }) {
  const min = LEVELS[level];
  const verdict = (r) => (r.ratio === null ? "unparsed: check by hand" : min === null ? "n/a at A" : r.ratio >= min ? "pass" : `fail (< ${min})`);
  return [
    `stack: ${stack} → ${stack === "mobile" ? "references/mobile-checklist.md, no static scan" : stack === "unknown" ? "unknown: suggest init-project" : "references/wcag-checklist.md + a11y-scan.mjs"}`,
    `contrast (${level}, normal text${min ? `; large text needs ${level === "AA" ? 3 : 4.5}` : ""}): ${tokens ? `${rows.length} token pair(s)` : "design-expert not installed, skipped"}`,
    ...(rows.length ? ["", "| Scope | Background | Foreground | Ratio | Result | Source |", "| --- | --- | --- | ---: | --- | --- |", ...rows.map((r) => `| ${r.scope} | ${r.background} | ${r.foreground} | ${r.ratio ?? "-"} | ${verdict(r)} | ${r.source} |`)] : []),
  ].join("\n");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const level = (opt("--level") ?? "AA").toUpperCase();
  if (!(level in LEVELS)) {
    process.stderr.write(`invalid --level ${level}: use A, AA or AAA\n`);
    process.exit(2);
  }
  const root = path.resolve(opt("--cwd") ?? process.cwd());
  // Token extraction lives in design-expert; reuse it when that skill is installed alongside.
  const extractor = fileURLToPath(new URL("../../design-expert/scripts/extract-tokens.mjs", import.meta.url));
  const tokens = fs.existsSync(extractor);
  const rows = tokens ? contrastPairs((await import(extractor)).cssVars(root)) : [];
  const stack = detectStack(root);
  process.stdout.write(`${args.includes("--json") ? JSON.stringify({ stack, level, rows }, null, 2) : formatReport({ stack, level, rows, tokens })}\n`);
  process.exit(LEVELS[level] !== null && rows.some((r) => r.ratio !== null && r.ratio < LEVELS[level]) ? 1 : 0);
}
