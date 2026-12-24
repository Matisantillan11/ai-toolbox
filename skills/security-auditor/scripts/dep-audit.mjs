#!/usr/bin/env node
// Deterministic dependency audit: detects the stack from lockfiles, runs its audit tool, summarizes by severity.
// Usage: node dep-audit.mjs [--cwd <dir>] [--json]
// Exit: 0 no high/critical · 1 high/critical found · 2 no supported lockfile or tool missing (unchecked is never a pass).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SEVERITIES = ["critical", "high", "moderate", "low", "info"];

/** Lockfile → ordered candidate commands (first available wins) and output parser. */
const STACKS = [
  { lock: "pnpm-lock.yaml", cmds: [["pnpm", "audit", "--json"]], parse: parseNpm },
  { lock: "package-lock.json", cmds: [["npm", "audit", "--json"]], parse: parseNpm },
  { lock: "yarn.lock", cmds: [["yarn", "npm", "audit", "--json"], ["yarn", "audit", "--json"]], parse: parseYarn },
  { lock: "bun.lock", cmds: [["bun", "audit"]], parse: parseText },
  ...["requirements.txt", "poetry.lock", "uv.lock"].map((lock) => ({ lock, cmds: [["pip-audit", "-f", "json"]], parse: parsePip })),
  { lock: "go.sum", cmds: [["govulncheck", "./..."]], parse: parseText },
  { lock: "Cargo.lock", cmds: [["cargo", "audit", "--json"]], parse: parseCargo },
];

const empty = () => Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
const tryJson = (s) => { try { return JSON.parse(s); } catch { return null; } };

function parseNpm(out) {
  const j = tryJson(out);
  const counts = empty();
  const v = j?.metadata?.vulnerabilities;
  if (v) for (const s of SEVERITIES) counts[s] = v[s] ?? 0;
  else if (j?.advisories) for (const a of Object.values(j.advisories)) counts[a.severity] = (counts[a.severity] ?? 0) + 1;
  else return null;
  return counts;
}

function parseYarn(out) {
  // shortcut: handles npm-style JSON and yarn classic ndjson summary; upgrade if yarn berry changes its schema.
  const whole = parseNpm(out);
  if (whole) return whole;
  for (const l of out.split("\n")) {
    const v = tryJson(l)?.data?.vulnerabilities;
    if (v) return { ...empty(), ...v };
  }
  return null;
}

function parsePip(out) {
  const j = tryJson(out);
  const deps = Array.isArray(j) ? j : j?.dependencies;
  if (!Array.isArray(deps)) return null;
  // shortcut: pip-audit gives no severity; every vuln counts as high so it never passes silently.
  return { ...empty(), high: deps.reduce((n, d) => n + (d.vulns?.length ?? 0), 0) };
}

function parseCargo(out) {
  const list = tryJson(out)?.vulnerabilities?.list;
  // shortcut: cargo-audit has no severity in the summary; every advisory counts as high.
  return Array.isArray(list) ? { ...empty(), high: list.length } : null;
}

function parseText(out, status) {
  // shortcut: text tools (bun, govulncheck) are judged by exit code; upgrade to JSON modes for real severity counts.
  return { ...empty(), high: status === 0 ? 0 : 1, note: status === 0 ? undefined : "tool reported vulnerabilities (exit code)" };
}

/** @param {string} cwd @returns {string|undefined} lockfile name */
export function detectLockfile(cwd) {
  return STACKS.find((s) => fs.existsSync(path.join(cwd, s.lock)))?.lock;
}

/** Default runner: {status, stdout, missing}. */
export function defaultRun(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf-8", maxBuffer: 256 * 1024 * 1024, timeout: 5 * 60 * 1000 });
  return { status: r.status ?? 1, stdout: `${r.stdout ?? ""}`, missing: r.error?.code === "ENOENT" };
}

/** @param {{cwd: string, run?: typeof defaultRun}} opts */
export function audit({ cwd, run = defaultRun }) {
  const stack = STACKS.find((s) => fs.existsSync(path.join(cwd, s.lock)));
  if (!stack) return { status: "unchecked", reason: "no supported lockfile found", exitCode: 2 };
  for (const [cmd, ...args] of stack.cmds) {
    const r = run(cmd, args, cwd);
    if (r.missing) continue;
    const counts = stack.parse(r.stdout, r.status);
    if (!counts) return { status: "unchecked", lockfile: stack.lock, tool: cmd, reason: `could not parse ${cmd} output (exit ${r.status})`, exitCode: 2 };
    const bad = counts.critical + counts.high;
    return { status: bad ? "vulnerable" : "ok", lockfile: stack.lock, tool: [cmd, ...args].join(" "), counts, exitCode: bad ? 1 : 0 };
  }
  return { status: "unchecked", lockfile: stack.lock, reason: `audit tool not installed (${stack.cmds.map((c) => c[0]).join(" / ")})`, exitCode: 2 };
}

function main(argv) {
  let cwd = process.cwd();
  const json = argv.includes("--json");
  const i = argv.indexOf("--cwd");
  if (i >= 0) cwd = path.resolve(argv[i + 1] ?? ".");
  const res = audit({ cwd });
  if (json) console.log(JSON.stringify(res, null, 2));
  else if (res.counts) {
    console.log(`dep-audit: ${res.status} (${res.lockfile} via ${res.tool})`);
    console.log(SEVERITIES.map((s) => `${s}=${res.counts[s]}`).join(" "));
    if (res.counts.note) console.log(res.counts.note);
  } else console.log(`dep-audit: UNCHECKED - ${res.reason}`);
  return res.exitCode;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
