// tech-debt-auditor: debt-scan.mjs evidence and debt-score.mjs scoring, report and trend.
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { codeSignals, depsBehind, openQuestions, scan } from "../skills/tech-debt-auditor/scripts/debt-scan.mjs"
import { effortOf, render, resultName, scoreOf, summarize, validate } from "../skills/tech-debt-auditor/scripts/debt-score.mjs"

const script = (rel) => fileURLToPath(new URL(`../skills/tech-debt-auditor/scripts/${rel}`, import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))
function repo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "debt-"))
  dirs.push(dir)
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), typeof content === "string" ? content : JSON.stringify(content))
  }
  spawnSync("git", ["init", "-q"], { cwd: dir })
  return dir
}

const APP = {
  "package.json": { name: "api", dependencies: { hono: "4.13.0", zod: "^4" } },
  "src/orders/orders.ts": "export function getOrders(input: any) {\n  // TODO: paginate\n  return []\n}\n",
  "src/orders/orders.spec.ts": "test('x', () => {})\n",
  "src/orders/types.ts": "export type Order = { id: string }\n",
  "src/billing/charge.ts": `${"const x = 1\n".repeat(401)}`,
  "src/billing/charge.spec.ts": `${"// long spec\n".repeat(500)}`,
  "src/users/users.ts": "// @ts-ignore\nexport const users = []\n",
  "FOUNDATIONS.md": "# Foundations\n## Open questions\n\n- Repository coverage against a real Postgres.\n- Migrations at deploy time.\n",
}

test("codeSignals: markers, type escapes, oversized production files and untested sources", () => {
  const s = codeSignals(repo(APP))
  assert.equal(s.sourceFiles, 6)
  assert.deepEqual(s.markers.at, ["src/orders/orders.ts:2"])
  assert.deepEqual(s.typeEscapes.at, ["src/orders/orders.ts:1", "src/users/users.ts:1"])
  assert.deepEqual(s.largeFiles.at, [{ file: "src/billing/charge.ts", lines: 402 }], "specs are never oversized")
  assert.deepEqual(s.untested.at, ["src/users/users.ts"], "types.ts needs no test; charge.ts has its spec")
})

test("openQuestions and depsBehind (network injected; --offline checks nothing)", async () => {
  const dir = repo(APP)
  assert.deepEqual(openQuestions(dir), ["Repository coverage against a real Postgres.", "Migrations at deploy time."])
  assert.equal(openQuestions(repo({ "package.json": {} })), null)
  fs.writeFileSync(path.join(dir, "FOUNDATIONS.md"), "## Open questions\n\n_None right now._\n")
  assert.deepEqual(openQuestions(dir), [])
  const fetch = async (url) => ({ ok: true, json: async () => ({ version: url.includes("hono") ? "5.0.6" : "4.0.0" }) })
  assert.deepEqual(await depsBehind(dir, { hono: "4.13.0", zod: "^4" }, { fetch }), { checked: true, behind: [{ name: "hono", version: "4.13.0", latest: "5.0.6", majors: 1 }] })
  assert.deepEqual(await depsBehind(dir, { hono: "4.13.0" }, { offline: true }), { checked: false, behind: [] })
})

test("scan: one scope per workspace package, with scanner counts and docs gaps", async () => {
  const root = repo({
    "package.json": { name: "acme" },
    "pnpm-workspace.yaml": "packages:\n  - apps/*\n",
    "apps/api/package.json": { name: "@acme/api", dependencies: { hono: "4" } },
    "apps/api/src/server.ts": "export const app = 1\n",
    "apps/web/package.json": { name: "@acme/web", dependencies: { next: "16.4.6" } },
    "apps/web/app/settings.tsx": 'export const S = () => <h1 className="bg-clip-text text-transparent">x</h1>\n',
  })
  const r = await scan(root, { offline: true })
  assert.equal(r.monorepo, true)
  assert.deepEqual(r.scopes.map((s) => [s.path, s.kind, s.sourceFiles]), [["apps/api", "backend", 1], ["apps/web", "frontend", 1]])
  assert.equal(r.scopes[1].scanners.ui.count, 1)
  assert.equal(r.scopes[0].scanners.ui, null, "UI scanners run on frontend scopes only")
  assert.ok(r.docsGaps.includes("AGENTS.md: missing"))
})

test("debt-scan CLI: exit 2 without a package.json", () => {
  const r = spawnSync(process.execPath, [script("debt-scan.mjs"), "--cwd", repo({}), "--offline"], { encoding: "utf-8" })
  assert.equal(r.status, 2)
})

const F = (severity, title, extra = {}) => ({ severity, lens: "code-health", title, impact: "Slows changes.", fix: "Split it.", effort: "M", ...extra })

test("debt-score: score, grade, risk and effort", () => {
  assert.deepEqual(scoreOf([]), { score: 100, grade: "A", risk: "Low", counts: { p0: 0, p1: 0, p2: 0, p3: 0 } })
  const s = scoreOf([F("p1", "a"), F("p2", "b"), F("p3", "c"), F("p3", "d")])
  assert.deepEqual([s.score, s.grade, s.risk], [91, "A", "High"])
  assert.equal(scoreOf([F("p0", "x")]).risk, "Critical")
  assert.equal(scoreOf(Array.from({ length: 8 }, (_, i) => F("p0", `x${i}`))).score, 0)
  assert.equal(effortOf([F("p3", "a", { effort: "S" }), F("p3", "b")]), "2.5–5 h")
  assert.equal(effortOf([F("p1", "a", { effort: "L" }), F("p1", "b", { effort: "XL" })]), "4–8 days")
  assert.equal(effortOf([]), "none")
})

test("debt-score: per app, the overall score is the apps' average, clean apps included", () => {
  const { overall, perApp } = summarize({ apps: ["apps/api", "apps/web"], findings: [F("p1", "a", { app: "apps/api" }), F("p1", "b", { app: "apps/api" })] })
  assert.deepEqual(perApp.map((a) => [a.app, a.score, a.risk]), [["apps/api", 88, "High"], ["apps/web", 100, "Low"]])
  assert.deepEqual([overall.score, overall.grade, overall.risk], [94, "A", "High"])
})

test("debt-score: validation names every problem", () => {
  assert.deepEqual(validate({ apps: ["web"], findings: [{ severity: "p4", lens: "style", title: "", impact: "x", fix: "y", effort: "XXL", app: "api" }] }), [
    "findings[0]: severity must be p0, p1, p2 or p3",
    "findings[0]: lens must be one of architecture, code-health, testing, dependencies, security, frontend, docs",
    "findings[0]: effort must be S, M, L or XL",
    "findings[0]: title is required",
    "findings[0]: app api is not in apps",
  ])
  assert.deepEqual(validate({ findings: [F("p2", "ok")] }), [])
})

test("debt-score: the report groups p0–p3 and embeds its data", () => {
  const md = render({ project: "acme", findings: [F("p0", "Secret in client bundle", { lens: "security", file: "app/env.ts", rule: "SECURITY.md: no secrets in NEXT_PUBLIC_*" })] }, "2026-12-27", null)
  assert.match(md, /^# Tech-debt audit — acme\n/)
  assert.match(md, /\| \*\*85\/100\*\* \| B \| Critical \| 2–4 h \| 1 \| 0 \| 0 \| 0 \|/)
  assert.match(md, /### p0 — blocks or endangers \(1\)\n\n- \*\*Secret in client bundle\*\* \(security · effort M\) — `app\/env.ts`\n  - Rule: SECURITY.md: no secrets in NEXT_PUBLIC_\*\n  - Impact: Slows changes.\n  - Fix: Split it./)
  assert.match(md, /### p3 — polish \(0\)\n\nNone\./)
  assert.match(md, /<!-- debt-data \{"version":1,"score":85,"findings":\[/)
})

test("debt-score CLI: writes result-<date>.md, -2 on the same day with the trend; invalid input writes nothing", () => {
  const root = repo({ "package.json": {} })
  const run = (input, ...a) => {
    const file = path.join(root, "findings.json")
    fs.writeFileSync(file, JSON.stringify(input))
    return spawnSync(process.execPath, [script("debt-score.mjs"), file, "--cwd", root, "--date", "2026-12-27", ...a], { encoding: "utf-8" })
  }
  const first = run({ project: "acme", findings: [F("p1", "Old"), F("p2", "Kept")] })
  assert.equal(first.status, 0, first.stderr)
  assert.match(first.stdout, /^wrote docs\/tech-debt-audit\/result-2026-12-27\.md · score 92\/100 \(A\) · risk High · effort 0\.5–1 days\n$/)
  const second = run({ project: "acme", findings: [F("p2", "Kept"), F("p3", "New")] })
  assert.match(second.stdout, /result-2026-12-27-2\.md · score 98\/100/)
  const md = fs.readFileSync(path.join(root, "docs/tech-debt-audit/result-2026-12-27-2.md"), "utf-8")
  assert.match(md, /## Trend since result-2026-12-27\.md\n\nScore 92 → 98 \(\+6\) · 1 new · 1 resolved\n\n\*\*New:\*\*\n- p3 New\n\n\*\*Resolved:\*\*\n- p1 Old/)
  assert.equal(resultName(path.join(root, "docs/tech-debt-audit"), "2026-12-27"), "result-2026-12-27-3.md")
  const bad = run({ findings: [F("p4", "x")] })
  assert.equal(bad.status, 2)
  assert.match(bad.stderr, /invalid findings, nothing written:\n- findings\[0\]: severity must be p0, p1, p2 or p3/)
  assert.equal(fs.readdirSync(path.join(root, "docs/tech-debt-audit")).length, 2)
  assert.equal(spawnSync(process.execPath, [script("debt-score.mjs"), path.join(root, "findings.json"), "--date", "27/12/2026"], { encoding: "utf-8" }).status, 2)
})
