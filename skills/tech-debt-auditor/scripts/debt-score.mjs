#!/usr/bin/env node
// Deterministic score and report for a tech-debt audit: validates the confirmed findings, scores them, and writes
// docs/tech-debt-audit/result-YYYY-MM-DD.md (-2, -3 on the same day) with the trend against the previous result.
// The findings are embedded at the end of the report so the next audit reads them back without parsing prose.
// Usage: node debt-score.mjs <findings.json> [--cwd <dir>] [--date YYYY-MM-DD] [--dry-run]
// Exit: 0 written (or printed with --dry-run) · 2 invalid findings or usage error; nothing is written on 2.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SEVERITIES = { p0: { weight: 15, label: "blocks or endangers", risk: "Critical" }, p1: { weight: 6, label: "major", risk: "High" }, p2: { weight: 2, label: "minor", risk: "Medium" }, p3: { weight: 0.5, label: "polish", risk: "Low" } };
export const LENSES = ["architecture", "code-health", "testing", "dependencies", "security", "frontend", "docs"];
export const EFFORT_HOURS = { S: [0.5, 1], M: [2, 4], L: [8, 24], XL: [24, 40] };
const DIR = "docs/tech-debt-audit";
const DATA = /<!-- debt-data (\{[\s\S]*\}) -->/;

const grade = (score) => (score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "F");
const keyOf = (f) => `${f.lens}|${f.title}|${f.file ?? ""}`;

/** Problems that make the input unusable; empty means valid. */
export function validate(input) {
  if (!input || typeof input !== "object" || !Array.isArray(input.findings)) return ["input must be an object with a findings array"];
  const apps = input.apps ?? null;
  if (apps !== null && (!Array.isArray(apps) || apps.some((a) => typeof a !== "string"))) return ["apps must be an array of names"];
  return input.findings.flatMap((f, i) => {
    const at = `findings[${i}]`;
    const p = [];
    if (!(f?.severity in SEVERITIES)) p.push(`${at}: severity must be p0, p1, p2 or p3`);
    if (!LENSES.includes(f?.lens)) p.push(`${at}: lens must be one of ${LENSES.join(", ")}`);
    if (!(f?.effort in EFFORT_HOURS)) p.push(`${at}: effort must be S, M, L or XL`);
    for (const field of ["title", "impact", "fix"]) if (typeof f?.[field] !== "string" || !f[field].trim()) p.push(`${at}: ${field} is required`);
    if (apps && f?.app !== undefined && !apps.includes(f.app)) p.push(`${at}: app ${f.app} is not in apps`);
    return p;
  });
}

/** Score, grade and risk of a set of findings. */
export function scoreOf(findings) {
  const score = Math.max(0, Math.round(100 - findings.reduce((sum, f) => sum + SEVERITIES[f.severity].weight, 0)));
  const worst = Object.keys(SEVERITIES).find((s) => findings.some((f) => f.severity === s));
  return { score, grade: grade(score), risk: worst ? SEVERITIES[worst].risk : "Low", counts: Object.fromEntries(Object.keys(SEVERITIES).map((s) => [s, findings.filter((f) => f.severity === s).length])) };
}

/** Effort range: "2–4 h" under a day, else days of 8 hours, rounded to halves. */
export function effortOf(findings) {
  const [low, high] = findings.reduce(([l, h], f) => [l + EFFORT_HOURS[f.effort][0], h + EFFORT_HOURS[f.effort][1]], [0, 0]);
  if (!findings.length) return "none";
  const days = (h) => Math.round((h / 8) * 2) / 2;
  return high < 8 ? `${low}–${high} h` : `${days(low)}–${days(high)} days`;
}

/** Per app (when the input names apps or findings carry one) and overall: the overall score is the apps' average. */
export function summarize(input) {
  const apps = input.apps ?? [...new Set(input.findings.map((f) => f.app).filter(Boolean))];
  const perApp = apps.map((app) => ({ app, ...scoreOf(input.findings.filter((f) => f.app === app)) }));
  const shared = input.findings.filter((f) => !f.app);
  const overall = scoreOf(input.findings);
  if (perApp.length) overall.score = Math.round([...perApp.map((a) => a.score), ...(shared.length ? [scoreOf(shared).score] : [])].reduce((a, b) => a + b, 0) / (perApp.length + (shared.length ? 1 : 0)));
  overall.grade = grade(overall.score);
  return { overall, perApp, effort: effortOf(input.findings) };
}

/** The newest earlier result's embedded data, or null. */
export function previousResult(dir, exclude) {
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter((f) => /^result-\d{4}-\d{2}-\d{2}(-\d+)?\.md$/.test(f) && f !== exclude)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  for (const f of files.reverse()) {
    const m = fs.readFileSync(path.join(dir, f), "utf-8").match(DATA);
    if (m) try { return { file: f, ...JSON.parse(m[1]) }; } catch { /* a hand-edited block: try the one before */ }
  }
  return null;
}

/** result-<date>.md, or -2, -3… when that day already has a result. */
export function resultName(dir, date) {
  for (let n = 1; ; n++) {
    const name = `result-${date}${n > 1 ? `-${n}` : ""}.md`;
    if (!fs.existsSync(path.join(dir, name))) return name;
  }
}

export function render(input, date, previous) {
  const { overall, perApp, effort } = summarize(input);
  const lines = [
    `# Tech-debt audit — ${input.project ?? "project"}`,
    "",
    `${date} · audited against the project's own docs (FOUNDATIONS, SECURITY, ACCESSIBILITY, SEO, DESIGN, AGENTS Stack) and general signals.`,
    "",
    "| Score | Grade | Risk | Effort | p0 | p1 | p2 | p3 |",
    "|---:|:---:|---|---|---:|---:|---:|---:|",
    `| **${overall.score}/100** | ${overall.grade} | ${overall.risk} | ${effort} | ${Object.values(overall.counts).join(" | ")} |`,
  ];
  if (previous) {
    const was = new Set(previous.findings.map(keyOf));
    const now = new Set(input.findings.map(keyOf));
    const added = input.findings.filter((f) => !was.has(keyOf(f)));
    const resolved = previous.findings.filter((f) => !now.has(keyOf(f)));
    const delta = overall.score - previous.score;
    lines.push("", `## Trend since ${previous.file}`, "", `Score ${previous.score} → ${overall.score} (${delta >= 0 ? "+" : ""}${delta}) · ${added.length} new · ${resolved.length} resolved`);
    if (added.length) lines.push("", "**New:**", ...added.map((f) => `- ${f.severity} ${f.title}`));
    if (resolved.length) lines.push("", "**Resolved:**", ...resolved.map((f) => `- ${f.severity} ${f.title}`));
  }
  if (perApp.length > 1) lines.push("", "## By app", "", "| App | Score | Grade | Risk | p0 | p1 | p2 | p3 |", "|---|---:|:---:|---|---:|---:|---:|---:|", ...perApp.map((a) => `| ${a.app} | ${a.score} | ${a.grade} | ${a.risk} | ${Object.values(a.counts).join(" | ")} |`));
  lines.push("", "## Findings");
  for (const [sev, { label }] of Object.entries(SEVERITIES)) {
    const list = input.findings.filter((f) => f.severity === sev);
    lines.push("", `### ${sev} — ${label} (${list.length})`, "");
    if (!list.length) lines.push("None.");
    for (const f of list) {
      lines.push(`- **${f.title}** (${f.lens} · effort ${f.effort}${f.app ? ` · ${f.app}` : ""})${f.file ? ` — \`${f.file}\`` : ""}`);
      if (f.rule) lines.push(`  - Rule: ${f.rule}`);
      lines.push(`  - Impact: ${f.impact}`, `  - Fix: ${f.fix}`);
    }
  }
  lines.push(
    "",
    "## How this was scored",
    "",
    `Score per app = 100 − ${Object.entries(SEVERITIES).map(([s, v]) => `${v.weight} per ${s}`).join(", ")} (minimum 0); overall = the apps' average. Grade A ≥ 90 · B ≥ 75 · C ≥ 60 · D ≥ 40 · F. Risk = the worst severity: p0 Critical, p1 High, p2 Medium, else Low. Effort per finding: ${Object.entries(EFFORT_HOURS).map(([k, [l, h]]) => `${k} ${l}–${h} h`).join(", ")}; totals in days of 8 hours.`,
    "",
    `<!-- debt-data ${JSON.stringify({ version: 1, score: overall.score, findings: input.findings })} -->`,
  );
  return `${lines.join("\n")}\n`;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const file = args.find((a, i) => !a.startsWith("--") && !["--cwd", "--date"].includes(args[i - 1]));
  const date = opt("--date") ?? new Date().toLocaleDateString("en-CA");
  const usage = (msg) => {
    process.stderr.write(`${msg}\nUsage: node debt-score.mjs <findings.json> [--cwd <dir>] [--date YYYY-MM-DD] [--dry-run]\n`);
    process.exit(2);
  };
  if (!file || !fs.existsSync(file)) usage(file ? `no such file: ${file}` : "findings file required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) usage(`invalid --date ${date}`);
  let input;
  try { input = JSON.parse(fs.readFileSync(file, "utf-8")); } catch { usage(`${file} is not valid JSON`); }
  const problems = validate(input);
  if (problems.length) usage(`invalid findings, nothing written:\n${problems.map((p) => `- ${p}`).join("\n")}`);
  const dir = path.join(path.resolve(opt("--cwd") ?? process.cwd()), DIR);
  const name = resultName(dir, date);
  const report = render(input, date, previousResult(dir, name));
  if (args.includes("--dry-run")) process.stdout.write(report);
  else {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), report);
    const { overall, effort } = summarize(input);
    process.stdout.write(`wrote ${path.posix.join(DIR, name)} · score ${overall.score}/100 (${overall.grade}) · risk ${overall.risk} · effort ${effort}\n`);
  }
}
