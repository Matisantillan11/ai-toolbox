#!/usr/bin/env node
// Deterministic UI scan: generic design tells, type and color overload, and trust gaps that code can decide.
// Each finding is evidence, not a verdict: the agent confirms it in context (a brand may choose glass on purpose).
// Accessibility is a11y-auditor's a11y-scan.mjs and XSS sinks are security-auditor's sink-scan.mjs, not this.
// Usage: node ui-scan.mjs [paths...] [--json]   (default path: cwd)
// Exit: 0 no findings · 1 findings · 2 usage error or nothing to scan.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EXTENSIONS = new Set([".html", ".jsx", ".tsx", ".vue", ".svelte", ".css"]);
const SKIP_DIRS = new Set(["node_modules", "dist", "build", ".next", ".git"]);
// Past these, a file has no type scale or palette (the same limits tack's Dune detector uses).
const MAX_FONT_SIZES = 7;
const MAX_TEXT_COLORS = 8;
// shortcut: tags are found by regex (quotes and two brace levels), not a parser; upgrade to an AST when false positives appear.
const TAG = /<([a-zA-Z][\w.-]*)((?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|[^<>"'{}])*)>/g;

const LINE_RULES = [
  { rule: "gradient-text", lens: "generic", severity: "p3", re: /\bbg-clip-text\b|background-clip:\s*text/, message: "gradient text for emphasis: let weight or size carry it" },
  { rule: "glass-glow", lens: "generic", severity: "p3", re: /\bbackdrop-blur(?:-\w+)?\b|backdrop-filter:\s*blur|shadow-\[0_0_|box-shadow:\s*0(?:px)?\s+0(?:px)?\s+\d/, message: "blur or zero-offset glow as decoration" },
  { rule: "side-stripe", lens: "generic", severity: "p3", re: /\bborder-[lrse]-(?:[2-8]|\[\d+px\])(?=[\s"'`]|$)|border-(?:left|right):\s*[2-9]px\s+solid/, message: "thick one-side accent border on a card, list item or alert" },
  { rule: "emoji-icon", lens: "generic", severity: "p3", re: /\p{Extended_Pictographic}/u, message: "emoji standing in for an icon: use the project's icon set" },
  { rule: "boilerplate-copy", lens: "generic", severity: "p2", re: /unlock the power|\bseamless(?:ly)?\b|elevate your|revolutioni[sz]e|in today's fast-paced|supercharge|game[- ]changer|next-level|cutting-edge|lorem ipsum/i, message: "copy that says nothing specific about this product" },
  { rule: "raw-error", lens: "trust", severity: "p1", re: /\{\s*\w*(?:err|error)\w*\.stack\s*\}|\{\s*JSON\.stringify\(\s*\w*(?:err|error)\w*/i, message: "raw error or stack trace rendered to the user" },
];

const ARBITRARY_PX = /\b-?(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y|text|leading|rounded|top|left|right|bottom)-\[(\d+(?:\.\d+)?px)\]/g;
const FONT_SIZE = /\btext-(?:xs|sm|base|lg|[2-9]?xl|\[[\d.]+(?:px|rem|em)\])(?=[\s"'`]|$)|font-size:\s*([\d.]+(?:px|rem|em))/g;
const TEXT_COLOR = /\btext-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}|\[#[0-9a-fA-F]{3,8}\]|black|white)(?=[\s"'`/]|$)|(?:^|[\s;{])color:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\))/g;

const attr = (attrs, name) => attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|\\{([^}]*)\\})`, "i"))?.slice(1).find((v) => v !== undefined);
const hasAttr = (attrs, name) => new RegExp(`(?:^|\\s)${name}(?=\\s*=|\\s|/|$)`, "i").test(attrs);

/** Pixel values a DESIGN.md declares (`13px`, `text-[13px]`): part of the project's scale, not arbitrary. */
export function declaredPx(designMd) {
  return new Set([...(designMd ?? "").matchAll(/\b(\d+(?:\.\d+)?px)\b/g)].map((m) => m[1]));
}

/** The nearest DESIGN.md at or above the file's directory, up to the repository root. */
function nearestDesign(file, cache = new Map()) {
  let dir = path.dirname(path.resolve(file));
  const seen = [];
  for (;;) {
    if (cache.has(dir)) break;
    seen.push(dir);
    const candidate = path.join(dir, "DESIGN.md");
    if (fs.existsSync(candidate)) { cache.set(dir, declaredPx(fs.readFileSync(candidate, "utf-8"))); break; }
    if (fs.existsSync(path.join(dir, ".git")) || path.dirname(dir) === dir) { cache.set(dir, new Set()); break; }
    dir = path.dirname(dir);
  }
  for (const d of seen) cache.set(d, cache.get(dir));
  return cache.get(dir);
}

export function scanText(text, { scale = new Set() } = {}) {
  const out = [];
  const lineAt = (i) => text.slice(0, i).split("\n").length;
  const add = (rule, lens, severity, index, message) => out.push({ line: lineAt(index), rule, lens, severity, message });

  text.split("\n").forEach((line, i) => {
    for (const r of LINE_RULES) if (r.re.test(line)) out.push({ line: i + 1, rule: r.rule, lens: r.lens, severity: r.severity, message: r.message });
  });

  for (const [re, max, rule, what] of [[FONT_SIZE, MAX_FONT_SIZES, "font-size-overload", "font sizes"], [TEXT_COLOR, MAX_TEXT_COLORS, "color-overload", "raw text colors"]]) {
    const seen = new Map();
    for (const m of text.matchAll(re)) if (!seen.has(m[1] ?? m[0].trim())) seen.set(m[1] ?? m[0].trim(), m.index);
    if (seen.size > max) add(rule, "overload", "p2", [...seen.values()][max], `${seen.size} distinct ${what} (more than ${max}): no clear scale`);
  }

  for (const m of text.matchAll(ARBITRARY_PX)) {
    if (!scale.has(m[1])) add("arbitrary-px", "overload", "p3", m.index, `arbitrary ${m[1]} outside the spacing or type scale (DESIGN.md declares the scale)`);
  }

  const async = /\basync\b|\bawait\b|useActionState|useMutation|\.mutate\(/.test(text);
  let cardDepth = 0;
  for (const m of text.matchAll(/<(\/?)Card(?=[\s>/])[^>]*?(\/?)>/g)) {
    if (m[1]) cardDepth = Math.max(0, cardDepth - 1);
    else if (!m[2]) {
      if (cardDepth >= 1) add("nested-card", "generic", "p2", m.index, "card inside a card: use spacing or a divider to group");
      cardDepth++;
    }
  }

  for (const m of text.matchAll(TAG)) {
    const [, tag, attrs] = m;
    const target = attr(attrs, "target")?.replace(/["'`]/g, "");
    if (target === "_blank" && !/noopener|noreferrer/.test(attr(attrs, "rel") ?? "")) add("blank-no-rel", "trust", "p2", m.index, 'target="_blank" without rel="noopener noreferrer"');
    if (tag === "input") {
      const type = (attr(attrs, "type") ?? "text").replace(/["'`]/g, "").toLowerCase();
      const hint = [attr(attrs, "name"), attr(attrs, "id"), attr(attrs, "autoComplete") ?? attr(attrs, "autocomplete")].join(" ");
      if (/password/i.test(hint) && type !== "password" && !/[{]/.test(attr(attrs, "type") ?? "")) add("password-type", "trust", "p1", m.index, 'password field without type="password"');
    }
    if (tag === "button" && async && /^["'{]*submit/.test(attr(attrs, "type") ?? "") && !hasAttr(attrs, "disabled") && !hasAttr(attrs, "aria-disabled")) {
      add("double-submit", "trust", "p2", m.index, "submit button with no pending/disabled state in a file with async work");
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

function collect(target, files) {
  if (fs.statSync(target).isFile()) { if (EXTENSIONS.has(path.extname(target))) files.push(target); return; }
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) collect(path.join(target, entry.name), files); }
    else if (EXTENSIONS.has(path.extname(entry.name))) files.push(path.join(target, entry.name));
  }
}

function usage(msg) {
  console.error(`ui-scan: ${msg}\nUsage: node ui-scan.mjs [paths...] [--json]`);
  return 2;
}

function main(argv) {
  const json = argv.includes("--json");
  const rest = argv.filter((a) => a !== "--json");
  const bad = rest.find((a) => a.startsWith("-"));
  if (bad) return usage(`unknown option ${bad}`);
  const files = [];
  for (const t of rest.length ? rest : [process.cwd()]) {
    if (!fs.existsSync(t)) return usage(`path not found: ${t}`);
    collect(t, files);
  }
  if (!files.length) return usage("no UI files to scan (.html .jsx .tsx .vue .svelte .css)");
  const findings = [];
  const designs = new Map();
  for (const file of files.sort()) {
    const lines = fs.readFileSync(file, "utf-8").split("\n");
    for (const f of scanText(lines.join("\n"), { scale: nearestDesign(file, designs) })) findings.push({ file, ...f, snippet: lines[f.line - 1].trim().slice(0, 160) });
  }
  if (json) console.log(JSON.stringify({ files: files.length, findings }, null, 2));
  else {
    for (const f of findings) console.log(`${f.file}:${f.line}  ${f.severity} ${f.lens}/${f.rule}  ${f.message}\n    ${f.snippet}`);
    console.log(`${findings.length} finding(s) in ${files.length} file(s)`);
  }
  return findings.length ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
