#!/usr/bin/env node
// Deterministic DESIGN.md gate: checks everything code can decide; judgement items stay with the agent.
// Usage: node validate-design-md.mjs [path=./DESIGN.md] [--json]
// Exit: 0 valid (warnings allowed) · 1 errors · 2 file missing or usage error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REQUIRED_KEYS = ["version", "name", "description", "colors", "typography", "rounded", "spacing"];
export const TOKEN_GROUPS = ["colors", "typography", "rounded", "spacing"];
export const SECTIONS = ["Overview", "Colors", "Typography", "Layout", "Elevation & Depth", "Shapes", "Components", "Do's and Don'ts"];
const NO_FOREGROUND = new Set(["background", "foreground", "border", "input", "ring"]);
const HEDGES = /\b(probably|likely|seems|might|typically)\b/i;
const LENGTH = /^-?(\d+\.?\d*|\.\d+)(px|rem|em)$/;
const COLOR = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(.+\)|var\(--[\w-]+\))$/i;
const REF = /\{([a-z][\w-]*)\.([\w-]+)\}/g;

// shortcut: YAML subset only (nested maps, scalars, quoted strings, `- ` lists, one-line `{k: v}` maps, comments);
// no anchors, multi-line scalars or flow lists. Upgrade if the template ever needs them.
function stripComment(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c;
    else if (c === "#" && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i);
  }
  return s;
}

function scalar(raw) {
  const s = raw.trim();
  if (/^"(.*)"$/s.test(s) || /^'(.*)'$/s.test(s)) return s.slice(1, -1);
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

function splitTop(s) {
  const parts = [];
  let q = null, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c;
    else if (c === ",") { parts.push(s.slice(start, i)); start = i + 1; }
  }
  parts.push(s.slice(start));
  return parts.filter((p) => p.trim());
}

const KEY = /^([^\s:"'{-][^:]*?|"[^"]*"):(?:\s+(.*))?$/;

/** @returns {{data: object, errors: string[]}} */
export function parseYaml(text) {
  const errors = [];
  const lines = [];
  for (const line of text.split("\n")) {
    const body = stripComment(line).replace(/\s+$/, "");
    if (body.trim()) lines.push({ indent: body.match(/^ */)[0].length, text: body.trim() });
  }

  const setKey = (obj, key, value, where) => {
    if (Object.hasOwn(obj, key)) errors.push(`duplicate key "${where}${key}"`);
    obj[key] = value;
  };
  const inline = (s, where) => {
    const obj = {};
    for (const part of splitTop(s.slice(1, -1))) {
      const m = KEY.exec(part.trim());
      if (!m) { errors.push(`cannot parse inline map entry "${part.trim()}" in ${where}`); continue; }
      setKey(obj, m[1].replace(/^"|"$/g, ""), scalar(m[2] ?? ""), `${where}.`);
    }
    return obj;
  };
  const value = (raw, where) => (raw.startsWith("{") && raw.endsWith("}") ? inline(raw, where) : scalar(raw));

  function block(i, indent, where) {
    if (lines[i].text.startsWith("- ")) {
      const list = [];
      while (i < lines.length && lines[i].indent === indent && lines[i].text.startsWith("- ")) {
        list.push(value(lines[i].text.slice(2).trim(), where));
        i++;
      }
      return [list, i];
    }
    const obj = {};
    while (i < lines.length && lines[i].indent === indent) {
      const m = KEY.exec(lines[i].text);
      if (!m) { errors.push(`cannot parse front matter line "${lines[i].text}"`); i++; continue; }
      const key = m[1].replace(/^"|"$/g, "");
      i++;
      if (m[2] !== undefined) setKey(obj, key, value(m[2], `${where}${key}`), where);
      else if (i < lines.length && lines[i].indent > indent) {
        const [child, next] = block(i, lines[i].indent, `${where}${key}.`);
        setKey(obj, key, child, where);
        i = next;
      } else setKey(obj, key, null, where);
    }
    if (i < lines.length && lines[i].indent > indent) {
      errors.push(`bad indentation at "${lines[i].text}"`);
      i = lines.length;
    }
    return [obj, i];
  }

  if (!lines.length) return { data: {}, errors };
  const [data] = block(0, lines[0].indent, "");
  return { data, errors };
}

const isMap = (v) => v && typeof v === "object" && !Array.isArray(v);
const isLength = (v) => v === 0 || (typeof v === "string" && (v === "0" || LENGTH.test(v)));

/** @param {string} content @returns {{errors: string[], warnings: string[]}} */
export function validate(content) {
  const errors = [], warnings = [];
  const fm = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(content);
  if (!fm) return { errors: ["front matter missing: the file must start with a --- YAML block"], warnings };
  const body = content.slice(fm[0].length);
  const { data, errors: parseErrors } = parseYaml(fm[1]);
  errors.push(...parseErrors);

  for (const k of REQUIRED_KEYS) if (data[k] == null || data[k] === "") errors.push(`front matter is missing required key "${k}"`);
  for (const g of TOKEN_GROUPS) if (data[g] != null && !isMap(data[g])) errors.push(`"${g}" must be a map`);
  const group = (g) => (isMap(data[g]) ? data[g] : {});

  // Token value shapes.
  for (const [k, v] of Object.entries(group("colors"))) {
    const ok = typeof v === "string" && (COLOR.test(v) || /^\{colors\.[\w-]+\}$/.test(v));
    if (!ok) errors.push(`colors.${k}: malformed color ${JSON.stringify(v)} (use hex, rgb/hsl/oklch(), or var(--name))`);
  }
  for (const [k, v] of Object.entries(group("typography"))) {
    if (!isMap(v)) { errors.push(`typography.${k}: must be a map of font properties`); continue; }
    const t = (f) => `typography.${k}.${f}`;
    if (typeof v.fontFamily !== "string" || !v.fontFamily) errors.push(`${t("fontFamily")}: required non-empty string`);
    if (!(typeof v.fontSize === "number" && v.fontSize > 0) && !(typeof v.fontSize === "string" && LENGTH.test(v.fontSize))) errors.push(`${t("fontSize")}: malformed ${JSON.stringify(v.fontSize)} (px/rem number or length)`);
    if (!(Number.isInteger(v.fontWeight) && v.fontWeight >= 100 && v.fontWeight <= 900 && v.fontWeight % 100 === 0)) errors.push(`${t("fontWeight")}: malformed ${JSON.stringify(v.fontWeight)} (100, 200 ... 900)`);
    if (!(typeof v.lineHeight === "number" && v.lineHeight > 0) && !(typeof v.lineHeight === "string" && LENGTH.test(v.lineHeight))) errors.push(`${t("lineHeight")}: malformed ${JSON.stringify(v.lineHeight)} (unitless number or length)`);
    if (v.letterSpacing !== undefined && !isLength(v.letterSpacing)) errors.push(`${t("letterSpacing")}: malformed ${JSON.stringify(v.letterSpacing)} (em/px/rem)`);
  }
  for (const g of ["rounded", "spacing"])
    for (const [k, v] of Object.entries(group(g))) if (!isLength(v)) errors.push(`${g}.${k}: malformed length ${JSON.stringify(v)} (px/rem/em)`);
  if (isMap(data.spacing) && data.spacing.unit == null) errors.push('spacing.unit: required base step');

  // Defined tokens and references.
  const defined = new Set();
  for (const g of [...TOKEN_GROUPS, "components"]) for (const k of Object.keys(group(g))) defined.add(`${g}.${k}`);
  const refsIn = (text) => [...text.matchAll(REF)].map((m) => `${m[1]}.${m[2]}`);
  const strings = (v) => (typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : []);
  const used = new Set();
  const check = (ref, where) => (defined.has(ref) ? used.add(ref) : errors.push(`${where}: reference {${ref}} does not resolve to a front matter token`));
  for (const g of [...TOKEN_GROUPS, "components"]) for (const s of strings(group(g))) for (const r of refsIn(s)) check(r, `front matter ${g}`);

  // Body: strip fenced code, then sections, refs, hedges.
  const prose = body.replace(/^```[\s\S]*?^```/gm, (m) => m.replace(/[^\n]/g, " "));
  const headings = [...prose.matchAll(/^## (.+?)\s*$/gm)].map((m) => m[1]);
  let last = -1;
  for (const s of SECTIONS) {
    const at = headings.indexOf(s);
    if (at < 0) errors.push(`body section "## ${s}" is missing`);
    else if (at < last) errors.push(`body section "## ${s}" is out of order (expected: ${SECTIONS.join(" > ")})`);
    else last = at;
  }
  prose.split("\n").forEach((line, i) => {
    for (const r of refsIn(line)) check(r, `body line ${i + 1}`);
    const h = HEDGES.exec(line);
    if (h) errors.push(`body line ${i + 1}: hedge word "${h[1]}"; state confirmed facts only`);
  });

  // Do's and Don'ts: >= 3 imperative bullets per list, at least one token reference.
  const dd = prose.split(/^## Do's and Don'ts\s*$/m)[1]?.split(/^## /m)[0];
  if (dd !== undefined)
    for (const list of ["Do", "Don't"]) {
      const sec = new RegExp(`^### ${list}\\s*$([\\s\\S]*?)(?=^### |$(?![\\s\\S]))`, "m").exec(dd)?.[1];
      if (sec === undefined) { errors.push(`"### ${list}" subsection is missing under "## Do's and Don'ts"`); continue; }
      const bullets = sec.split("\n").filter((l) => /^\s*[-*] /.test(l));
      if (bullets.length < 3) errors.push(`"### ${list}" has ${bullets.length} bullets; at least 3 required`);
      if (!bullets.some((b) => refsIn(b).length)) errors.push(`"### ${list}" bullets name no {group.key} token`);
      for (const b of bullets) if (/^\s*[-*] (consider|try|maybe|perhaps)\b/i.test(b)) errors.push(`"### ${list}" bullet is not imperative: ${b.trim()}`);
    }

  // Warnings: unused tokens, missing foreground pairs.
  for (const t of defined) if (!t.startsWith("components.") && !used.has(t)) warnings.push(`unused token {${t}} is never referenced`);
  for (const k of Object.keys(group("colors")))
    if (!NO_FOREGROUND.has(k) && !k.endsWith("-foreground") && !(`${k}-foreground` in group("colors")))
      warnings.push(`colors.${k} has no ${k}-foreground pair; the body must say why`);
  return { errors, warnings };
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const rest = args.filter((a) => a !== "--json");
  if (rest.some((a) => a.startsWith("-")) || rest.length > 1) {
    console.error("usage: validate-design-md.mjs [path=./DESIGN.md] [--json]");
    process.exit(2);
  }
  const file = path.resolve(rest[0] ?? "DESIGN.md");
  let content;
  try { content = fs.readFileSync(file, "utf8"); } catch {
    console.error(`file not found: ${file}`);
    process.exit(2);
  }
  const { errors, warnings } = validate(content);
  const valid = errors.length === 0;
  if (json) console.log(JSON.stringify({ file, valid, errors, warnings }, null, 2));
  else {
    for (const e of errors) console.log(`error: ${e}`);
    for (const w of warnings) console.log(`warning: ${w}`);
    console.log(`${valid ? "PASS" : "FAIL"}: ${errors.length} errors, ${warnings.length} warnings (${file})`);
  }
  process.exit(valid ? 0 : 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
