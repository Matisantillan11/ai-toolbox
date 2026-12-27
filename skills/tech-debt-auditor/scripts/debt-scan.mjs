#!/usr/bin/env node
// Deterministic tech-debt evidence per scope (the root, or each workspace package): markers, type escapes,
// oversized and untested files, dependencies behind latest, docs gaps, open questions, and the counts of the
// sibling scanners (a11y-scan, ui-scan, sink-scan, secret-scan). Leads, not verdicts: the agent confirms each
// one against the project's own docs before it becomes a finding.
// Usage: node debt-scan.mjs [--cwd <dir>] [--offline] [--json]
// Exit: 0 printed · 2 usage error.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detect, stackOf } from "../../init-project/scripts/detect.mjs";
import { latestVersion, localVersion } from "../../nodejs-best-practices/scripts/versions.mjs";

const SKILLS = fileURLToPath(new URL("../../", import.meta.url));
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte)$/;
const NOT_SOURCE = /(\.(spec|test|stories|d)\.[jt]sx?$|(^|\/)(node_modules|dist|build|\.next|coverage|__tests__|tests?|e2e|scripts|migrations|drizzle)\/|\.config\.[cm]?[jt]s$|(^|\/)(index|main|layout|page|route|loading|error|not-found|types|constants)\.[jt]sx?$)/;
const MAX_LINES = 400;
const MAX_LISTED = 20;
const MARKER = /\b(TODO|FIXME|HACK|XXX)\b/;
const TYPE_ESCAPE = /:\s*any\b|\bas any\b|<any>|@ts-ignore|@ts-expect-error|eslint-disable/;

/** Tracked files under `dir` (git), relative to it; untracked repos fall back to an empty list. */
function trackedFiles(dir) {
  const r = spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "."], { cwd: dir, encoding: "utf-8" });
  return r.status === 0 ? r.stdout.split("\n").filter(Boolean) : [];
}

/** Line-level signals across a scope's source files, each capped to MAX_LISTED locations. */
export function codeSignals(dir) {
  const files = trackedFiles(dir).filter((f) => SOURCE.test(f) && !/(^|\/)(node_modules|dist|build|\.next)\//.test(f));
  const markers = [];
  const escapes = [];
  const large = [];
  for (const file of files) {
    const lines = fs.readFileSync(path.join(dir, file), "utf-8").split("\n");
    // Long behavior specs are normal; only production files count as oversized.
    if (lines.length > MAX_LINES && !/\.(spec|test|stories)\.[jt]sx?$/.test(file)) large.push({ file, lines: lines.length });
    lines.forEach((line, i) => {
      if (MARKER.test(line)) markers.push(`${file}:${i + 1}`);
      if (TYPE_ESCAPE.test(line)) escapes.push(`${file}:${i + 1}`);
    });
  }
  // shortcut: a test counts when a .spec/.test file with the same base name sits anywhere in the scope; upgrade to coverage data when a report exists.
  const tested = new Set(files.filter((f) => /\.(spec|test)\.[jt]sx?$/.test(f)).map((f) => path.basename(f).replace(/\.(spec|test)\.[jt]sx?$/, "")));
  const untested = files.filter((f) => !NOT_SOURCE.test(f) && !tested.has(path.basename(f).replace(/\.[^.]+$/, "")));
  const cap = (list) => ({ count: list.length, at: list.slice(0, MAX_LISTED) });
  return { sourceFiles: files.length, markers: cap(markers), typeEscapes: cap(escapes), largeFiles: cap(large.sort((a, b) => b.lines - a.lines)), untested: cap(untested) };
}

/** Framework, styling, data and testing packages whose installed major is behind the latest. */
export async function depsBehind(dir, deps, { offline = false, fetch: fetchImpl } = {}) {
  if (offline) return { checked: false, behind: [] };
  const { framework, styling, data, testing } = stackOf(deps);
  const names = [...framework, ...styling, ...data, ...testing].map((d) => d.slice(0, d.lastIndexOf(" ")));
  const behind = [];
  for (const name of names) {
    const local = localVersion(dir, name);
    const latest = await latestVersion(name, fetchImpl);
    if (local && latest && Number.parseInt(latest, 10) > Number.parseInt(local.version, 10)) behind.push({ name, version: local.version, latest, majors: Number.parseInt(latest, 10) - Number.parseInt(local.version, 10) });
  }
  return { checked: true, behind };
}

/** Bullets under FOUNDATIONS.md's "Open questions" that aren't "None". */
export function openQuestions(dir) {
  const file = path.join(dir, "FOUNDATIONS.md");
  if (!fs.existsSync(file)) return null;
  const body = fs.readFileSync(file, "utf-8").match(/^## Open questions[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/m)?.[1] ?? "";
  return [...body.matchAll(/^\s*[-*]\s+(.+)$/gm)].map((m) => m[1].trim()).filter((q) => !/^_?none/i.test(q));
}

/** Findings count of a sibling scanner run with --json, or null when it isn't installed or can't run. */
function scanner(rel, args, cwd) {
  const script = path.join(SKILLS, rel);
  if (!fs.existsSync(script)) return null;
  const r = spawnSync(process.execPath, [script, ...args, "--json"], { cwd, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });
  try {
    const out = JSON.parse(r.stdout);
    const list = Array.isArray(out) ? out : out.findings ?? out.candidates ?? [];
    return { count: list.length, exit: r.status };
  } catch { return null; }
}

/** Docs gaps from init-project's docs-check, for the whole project. */
function docsGaps(root) {
  const script = path.join(SKILLS, "init-project/scripts/docs-check.mjs");
  if (!fs.existsSync(script)) return null;
  const r = spawnSync(process.execPath, [script, "--cwd", root], { encoding: "utf-8" });
  return r.stdout.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
}

/** Evidence for every scope; `fetch` is injectable so tests never hit the network. */
export async function scan(root, { offline = false, fetch: fetchImpl } = {}) {
  const d = await detect(root);
  const scopes = d.packages.length ? d.packages.map((p) => ({ name: p.name, path: p.path, kind: p.kind })) : [{ name: d.name, path: ".", kind: d.kind ?? "library" }];
  const out = [];
  for (const s of scopes) {
    const dir = path.join(root, s.path);
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf-8"));
    const code = codeSignals(dir);
    const sources = trackedFiles(dir).filter((f) => SOURCE.test(f)).map((f) => path.join(dir, f));
    out.push({
      ...s,
      ...code,
      deps: await depsBehind(dir, { ...pkg.dependencies, ...pkg.devDependencies }, { offline, fetch: fetchImpl }),
      openQuestions: openQuestions(dir),
      scanners: {
        sinks: sources.length ? scanner("security-auditor/scripts/sink-scan.mjs", ["--cwd", root, ...sources], root) : null,
        secrets: sources.length ? scanner("security-auditor/scripts/secret-scan.mjs", ["--cwd", root, ...sources], root) : null,
        a11y: s.kind === "frontend" ? scanner("a11y-auditor/scripts/a11y-scan.mjs", [dir], root) : null,
        ui: s.kind === "frontend" ? scanner("frontend-craft/scripts/ui-scan.mjs", [dir], root) : null,
      },
    });
  }
  return { project: d.name, monorepo: d.packages.length > 0, docsGaps: docsGaps(root), scopes: out };
}

function format(r) {
  const lines = [`project: ${r.project}${r.monorepo ? " (monorepo)" : ""}`, `docs gaps: ${r.docsGaps === null ? "init-project not installed" : r.docsGaps.length ? `${r.docsGaps.length}\n${r.docsGaps.map((g) => `  - ${g}`).join("\n")}` : "none"}`];
  const list = (sig) => `${sig.count}${sig.at.length ? `\n${sig.at.map((x) => `    ${typeof x === "string" ? x : `${x.file} (${x.lines} lines)`}`).join("\n")}` : ""}`;
  for (const s of r.scopes) {
    const scans = Object.entries(s.scanners).filter(([, v]) => v).map(([k, v]) => `${k} ${v.count}`).join(" · ") || "none run";
    lines.push(
      `\n== ${s.path} (${s.kind}) · ${s.sourceFiles} source files`,
      `  markers (TODO/FIXME/HACK/XXX): ${list(s.markers)}`,
      `  type escapes (any, ts-ignore, eslint-disable): ${list(s.typeEscapes)}`,
      `  files over ${MAX_LINES} lines: ${list(s.largeFiles)}`,
      `  source files with no spec/test: ${list(s.untested)}`,
      `  deps behind latest major: ${s.deps.checked ? s.deps.behind.map((b) => `${b.name} ${b.version} → ${b.latest}`).join(", ") || "none" : "not checked (--offline)"}`,
      `  FOUNDATIONS open questions: ${s.openQuestions === null ? "no FOUNDATIONS.md" : s.openQuestions.length}`,
      `  scanners: ${scans}`,
    );
  }
  return lines.join("\n");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const root = path.resolve(args.includes("--cwd") ? args[args.indexOf("--cwd") + 1] : process.cwd());
  if (!fs.existsSync(path.join(root, "package.json"))) {
    process.stderr.write(`no package.json in ${root}\nUsage: node debt-scan.mjs [--cwd <dir>] [--offline] [--json]\n`);
    process.exit(2);
  }
  const r = await scan(root, { offline: args.includes("--offline") });
  process.stdout.write(`${args.includes("--json") ? JSON.stringify(r, null, 2) : format(r)}\n`);
}
