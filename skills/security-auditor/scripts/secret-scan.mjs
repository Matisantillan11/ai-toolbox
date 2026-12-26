#!/usr/bin/env node
// Deterministic secret scan of the uncommitted working tree (added lines of `git diff HEAD` + untracked files).
// Usage: node secret-scan.mjs [--base <ref>] [--cwd <dir>] [--json] [file...]
// Exit: 0 clean · 1 findings · 2 usage error or not a git repo.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
const MAX_FILE_BYTES = 1024 * 1024;

// shortcut: regex patterns catch well-known formats only; upgrade to a dedicated scanner (gitleaks/trufflehog) for broad coverage.
const PATTERNS = [
  ["aws-access-key", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["github-token", /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ["slack-token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["stripe-key", /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}\b/],
  ["google-api-key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["private-key", /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----/],
  ["jwt", /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/],
  ["connection-string", /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@"']+:([^\s@"']+)@[^\s"']+/i],
];
// The keyword ends the identifier (access_token, SECRET_KEY, apiTokenValue), so words like `tokenize` don't match.
const GENERIC = /\b[\w.-]*(?:password|passwd|secret|token|api[_-]?key)(?:[_-]?(?:key|value))?["']?\s*[:=]\s*["']([^"'\s]{8,})["']/i;
const PLACEHOLDER = /^(?:x+|\*+|<.*>|\$\{.*\}|\{\{.*\}\}|changeme|example|placeholder|your[_-].*|test|dummy|process\.env.*)$/i;
const ENV_SAFE = /\.(?:example|sample|template)$/;

/** Mask a secret: first 4 characters then ***. */
export const mask = (s) => `${s.slice(0, 4)}***`;

function entropy(s) {
  const counts = {};
  for (const c of s) counts[c] = (counts[c] ?? 0) + 1;
  return -Object.values(counts).reduce((a, n) => a + (n / s.length) * Math.log2(n / s.length), 0);
}

/** @param {string} text one line @returns {{rule: string, secret: string}[]} */
export function scanLine(text) {
  const hits = [];
  for (const [rule, re] of PATTERNS) {
    const m = re.exec(text);
    if (!m) continue;
    const secret = rule === "connection-string" ? m[1] : m[0];
    if (rule === "connection-string" && PLACEHOLDER.test(secret)) continue;
    hits.push({ rule, secret });
  }
  const g = GENERIC.exec(text);
  // shortcut: entropy threshold 3.0 misses short or low-variety secrets; upgrade to per-rule allowlists when noisy.
  if (g && !PLACEHOLDER.test(g[1]) && entropy(g[1]) >= 3.0 && !hits.some((h) => text.includes(h.secret) && h.secret.includes(g[1]))) {
    hits.push({ rule: "generic-secret", secret: g[1] });
  }
  return hits;
}

function git(cwd, args) {
  const r = spawnSync("git", args, { cwd, encoding: "utf-8", maxBuffer: 256 * 1024 * 1024 });
  return { ok: r.status === 0, out: r.stdout ?? "" };
}

/** Added lines of a unified diff (-U0) as {file, line, text}. */
export function parseAdded(diff) {
  const added = [];
  let file = null;
  let line = 0;
  for (const l of diff.split("\n")) {
    if (l.startsWith("+++ ")) file = l === "+++ /dev/null" ? null : l.slice(6);
    else if (l.startsWith("@@")) line = Number(/\+(\d+)/.exec(l)?.[1] ?? 0);
    else if (file && l.startsWith("+")) added.push({ file, line: line++, text: l.slice(1) });
  }
  return added;
}

/** Lines to scan: added lines of the diff plus untracked files in full, or the given files. */
export function changedLines({ cwd, base, files = [] }) {
  const lines = [];
  const addFile = (rel) => {
    const abs = path.resolve(cwd, rel);
    try {
      if (!fs.statSync(abs).isFile() || fs.statSync(abs).size > MAX_FILE_BYTES) return;
      const buf = fs.readFileSync(abs);
      if (buf.includes(0)) return;
      buf.toString("utf-8").split("\n").forEach((text, i) => lines.push({ file: rel, line: i + 1, text }));
    } catch { /* unreadable or deleted: skip */ }
  };
  if (files.length) files.forEach(addFile);
  else {
    const head = git(cwd, ["rev-parse", "--verify", "-q", "HEAD"]).ok ? "HEAD" : EMPTY_TREE;
    const range = base ? [`${base}...HEAD`] : [head];
    lines.push(...parseAdded(git(cwd, ["diff", "-U0", "--no-color", "--no-ext-diff", ...range]).out));
    if (!base) git(cwd, ["ls-files", "--others", "--exclude-standard"]).out.split("\n").filter(Boolean).forEach(addFile);
  }
  return lines;
}

/** @param {{cwd: string, base?: string, files?: string[]}} opts */
export function scan(opts) {
  const { cwd } = opts;
  const lines = changedLines(opts);
  const findings = [];
  for (const { file, line, text } of lines) {
    for (const { rule, secret } of scanLine(text)) findings.push({ file, line, rule, match: mask(secret) });
  }
  for (const f of git(cwd, ["ls-files"]).out.split("\n").filter(Boolean)) {
    const name = path.basename(f);
    if (name.startsWith(".env") && !ENV_SAFE.test(name)) findings.push({ file: f, line: 0, rule: "tracked-env-file", match: name });
  }
  return findings;
}

function main(argv) {
  const opts = { cwd: process.cwd(), json: false, base: undefined, files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") opts.json = true;
    else if (a === "--base" || a === "--cwd") {
      if (!argv[i + 1]) return usage(`${a} needs a value`);
      opts[a.slice(2)] = argv[++i];
    } else if (a.startsWith("--")) return usage(`unknown option ${a}`);
    else opts.files.push(a);
  }
  opts.cwd = path.resolve(opts.cwd);
  if (!git(opts.cwd, ["rev-parse", "--is-inside-work-tree"]).ok) return usage("not a git repository");
  const findings = scan(opts);
  if (opts.json) console.log(JSON.stringify({ clean: findings.length === 0, findings }, null, 2));
  else if (!findings.length) console.log("secret-scan: clean");
  else {
    console.log(`secret-scan: ${findings.length} finding(s)`);
    for (const f of findings) console.log(`${f.file}${f.line ? `:${f.line}` : ""}  ${f.rule}  ${f.match}`);
  }
  return findings.length ? 1 : 0;
}

function usage(msg) {
  console.error(`secret-scan: ${msg}\nUsage: node secret-scan.mjs [--base <ref>] [--cwd <dir>] [--json] [file...]`);
  return 2;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
