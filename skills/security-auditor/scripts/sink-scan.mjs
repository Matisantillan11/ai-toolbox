#!/usr/bin/env node
// Deterministic sink scan of the change: lines that reach a dangerous API (eval, shell, raw HTML, string-built
// SQL, weak crypto, wildcard CORS...). These are leads, not verdicts: the agent decides whether untrusted
// input reaches each one, and reviews what no pattern can see (authorization, business logic).
// Usage: node sink-scan.mjs [--base <ref>] [--cwd <dir>] [--json] [file...]
// Exit: 0 no candidates · 1 candidates to review · 2 usage error or not a git repo.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { changedLines } from "./secret-scan.mjs";

const CODE = /\.(m?[jt]sx?|cjs|py|rb|php|go|java|kt|cs|rs|vue|svelte|html)$/;
const TEST = /(\.|\/)(test|spec)s?[./]|__tests__\//;

export const SINKS = [
  { rule: "code-eval", area: "injection", re: /\beval\s*\(|new\s+Function\s*\(|\b(setTimeout|setInterval)\s*\(\s*["'`]/ },
  { rule: "shell-exec", area: "injection", re: /\b(exec|execSync|spawn|spawnSync)\s*\([^)]*(`[^`]*\$\{|\+\s*\w)|shell\s*:\s*true|\bos\.system\s*\(|subprocess\.\w+\([^)]*shell\s*=\s*True/ },
  { rule: "raw-html", area: "xss", re: /dangerouslySetInnerHTML|\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|document\.write\s*\(|\bv-html\s*=|\{@html\s/ },
  { rule: "sql-concat", area: "injection", re: /\b(SELECT\b[^;]*?\bFROM|INSERT\s+INTO|UPDATE\s+[\w."`]+\s+SET|DELETE\s+FROM)\b[^;]*?(\$\{|["'`]\s*\+\s*\w|%s|\.format\()|\.(query|execute|raw|\$queryRawUnsafe|\$executeRawUnsafe)\s*\(\s*`[^`]*\$\{/i },
  { rule: "unsafe-deserialize", area: "deserialization", re: /\b(pickle|cPickle|marshal)\.loads?\s*\(|yaml\.load\s*\((?![^)]*SafeLoader)|\bunserialize\s*\(|node-serialize/ },
  { rule: "weak-hash", area: "crypto", re: /createHash\s*\(\s*["'](md5|sha1)["']|hashlib\.(md5|sha1)\s*\(|\b(md5|sha1)\s*\(/i },
  { rule: "insecure-random", area: "crypto", re: /Math\.random\s*\(\)[^;]*(token|secret|password|nonce|salt|otp|key|id)|(token|secret|password|nonce|salt|otp)\w*\s*[:=][^;]*Math\.random/i },
  { rule: "wildcard-cors", area: "exposure", re: /Access-Control-Allow-Origin["']?\s*[,:]\s*["']\*|origin\s*:\s*(["']\*["']|true)\b/ },
  { rule: "tls-disabled", area: "exposure", re: /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["']?0|verify\s*=\s*False/ },
  { rule: "path-from-input", area: "traversal", re: /\b(readFile|readFileSync|createReadStream|sendFile|res\.download|open)\s*\([^)]*\b(req|request|params|query|body)\.\w+/ },
  { rule: "url-from-input", area: "ssrf", re: /\b(fetch|axios(\.\w+)?|got|request|http\.get|https\.get|urlopen|requests\.\w+)\s*\(\s*(req|request|params|query|body)\b/ },
];

/** Candidate sinks in the changed lines of code files (tests excluded). */
export function sinkScan(opts) {
  const candidates = [];
  for (const { file, line, text } of changedLines(opts)) {
    if (!CODE.test(file) || TEST.test(file) || /^\s*(\/\/|#|\*)/.test(text)) continue;
    for (const { rule, area, re } of SINKS) if (re.test(text)) candidates.push({ file, line, rule, area, code: text.trim().slice(0, 140) });
  }
  return candidates;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opts = { cwd: process.cwd(), base: undefined, files: [] };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--base" || args[i] === "--cwd") opts[args[i].slice(2)] = args[++i];
    else if (args[i] !== "--json") opts.files.push(args[i]);
  }
  opts.cwd = path.resolve(opts.cwd);
  if (spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { cwd: opts.cwd }).status !== 0) {
    process.stderr.write("sink-scan: not a git repository\nUsage: node sink-scan.mjs [--base <ref>] [--cwd <dir>] [--json] [file...]\n");
    process.exit(2);
  }
  const found = sinkScan(opts);
  if (args.includes("--json")) console.log(JSON.stringify({ candidates: found }, null, 2));
  else if (!found.length) console.log("sink-scan: no candidate sinks in the change");
  else {
    console.log(`sink-scan: ${found.length} candidate(s) to review — decide if untrusted input reaches each`);
    for (const c of found) console.log(`${c.file}:${c.line}  ${c.rule} (${c.area})  ${c.code}`);
  }
  process.exit(found.length ? 1 : 0);
}
