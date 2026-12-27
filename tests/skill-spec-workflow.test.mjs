// propose's change.mjs, impact's impact.mjs and sync's sync.mjs: the deterministic half of the spec-driven workflow.
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { DESIGN_SECTIONS, checkChange, changePath, tasks } from "../skills/propose/scripts/change.mjs"
import { assess } from "../skills/impact/scripts/impact.mjs"
import { applyDelta, sync } from "../skills/sync/scripts/sync.mjs"

const script = (rel) => fileURLToPath(new URL(`../skills/${rel}`, import.meta.url))
const run = (rel, args, cwd) => spawnSync(process.execPath, [script(rel), ...args], { cwd, encoding: "utf-8" })
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "change-")); dirs.push(d); return d }
const write = (root, rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text) }

const PROPOSAL = (tier = "medium") => `# CSV export\n\n## Why\nAdmins copy rows by hand.\n## Context\nSessions table in sessions-table.tsx.\n## Scope\nExport button. Out: PDF.\n## Impact\nTier: ${tier}\nStack: frontend\n## Acceptance criteria\n- [ ] Exports up to 10000 rows as CSV\n`
const DESIGN = (security = "Escape cells starting with =.") => DESIGN_SECTIONS.map((s) => `## ${s}\n${s === "Security & validation" ? security : "N/A"}\n`).join("\n")
const DELTA = `## ADDED Requirements\n### Requirement: CSV export\nAdmins export the table as CSV.\n#### Scenario: Export\n- WHEN an admin clicks Export\n- THEN a CSV with 10000 rows downloads\n`
const TASKS = "## 1. Export slice\n- [x] 1.1 Button and CSV builder with tests\n- [ ] 1.2 Wire it into the table\n"

function change(root, name = "csv-export", { tier, security, delta = DELTA, tasksMd = TASKS } = {}) {
  const base = `docs/changes/${name}`
  write(root, `${base}/proposal.md`, PROPOSAL(tier))
  write(root, `${base}/design.md`, DESIGN(security))
  write(root, `${base}/tasks.md`, tasksMd)
  write(root, `${base}/specs/sessions/spec.md`, delta)
}

test("change: path and check pass a complete change and name each gap", () => {
  const root = tmp()
  assert.deepEqual(changePath(root, "csv-export"), { path: "docs/changes/csv-export", exists: false })
  change(root)
  assert.deepEqual(checkChange(root, "csv-export"), [])
  write(root, "docs/changes/bad/proposal.md", "## Why\nx\n## Impact\nsoon\n## Acceptance criteria\nworks well\n⚠️ Clarify: which role?\n")
  write(root, "docs/changes/bad/specs/a/spec.md", "### Requirement: Stray\n## MODIFIED Requirements\n### Requirement: Fast\nIt is fast.\n### Requirement: Fast\n")
  assert.deepEqual(checkChange(root, "bad"), [
    "proposal.md: missing section Context",
    "proposal.md: missing section Scope",
    "proposal.md: Impact has no `Tier: low|medium|high` line",
    "proposal.md: Impact has no `Stack: fullstack|backend|frontend` line",
    "proposal.md: acceptance criteria are not `- [ ]` items",
    "missing design.md",
    "missing tasks.md",
    "specs/a/spec.md: requirements outside a delta section (a delta holds only the changes)",
    "specs/a/spec.md: MODIFIED requirement without a #### Scenario: Fast",
    "specs/a/spec.md: requirement named twice: Fast",
    "specs/a/spec.md: MODIFIED requirement without a #### Scenario: Fast",
    "proposal.md: unresolved ⚠️ Clarify: which role?",
  ])
})

test("change: a high-impact change needs real security and rollback sections; vague scenarios are flagged", () => {
  const root = tmp()
  change(root, "risky", { tier: "high", security: "N/A", delta: DELTA.replace("10000 rows downloads", "file downloads fast") })
  assert.deepEqual(checkChange(root, "risky"), [
    "design.md: Security & validation can't be N/A for a high-impact change",
    "design.md: Rollback & rollout can't be N/A for a high-impact change",
    "specs/sessions/spec.md: vague, add a number or a concrete rule: - THEN a CSV with file downloads fast",
  ])
})

test("change: tasks lists every checkbox with its file and one-based line, across tasks/*.md", () => {
  const root = tmp()
  change(root)
  write(root, "docs/changes/csv-export/tasks/2-docs.md", "- [ ] 2.1 Document the export\n")
  assert.deepEqual(tasks(root, "csv-export").map((t) => [t.sourcePath, t.line, t.done]), [
    ["docs/changes/csv-export/tasks.md", 2, true],
    ["docs/changes/csv-export/tasks.md", 3, false],
    ["docs/changes/csv-export/tasks/2-docs.md", 1, false],
  ])
  const r = run("propose/scripts/change.mjs", ["tasks", "csv-export"], root)
  assert.equal(r.status, 0)
  assert.match(r.stdout, /^tasks: 1\/3 done\ndocs\/changes\/csv-export\/tasks.md:3  1.2 Wire it into the table\n/)
})

test("change CLI: a missing change is a hard stop (exit 2) naming the open ones; bad names are usage errors", () => {
  const root = tmp()
  change(root)
  const r = run("propose/scripts/change.mjs", ["tasks", "nope"], root)
  assert.equal(r.status, 2)
  assert.match(r.stderr, /no change docs\/changes\/nope\/ · open changes: csv-export/)
  assert.equal(run("propose/scripts/change.mjs", ["check", "Not Kebab"], root).status, 2)
  assert.equal(run("propose/scripts/change.mjs", ["check", "csv-export"], root).status, 0)
})

test("impact: the highest rating wins, sensitive paths and unclear requirements raise it", () => {
  assert.equal(assess({ ratings: { criticality: "low", reversibility: "l", observability: "low" }, files: ["src/button.tsx"] }).route, "inline")
  assert.equal(assess({ ratings: { criticality: "medium" } }).tier, "medium")
  assert.equal(assess({ unclear: true }).tier, "medium")
  const r = assess({ files: ["src/auth/login.ts", "package.json", "db/migrations/001.sql", "src/author-card.tsx"] })
  assert.equal(r.tier, "high")
  assert.deepEqual(r.flags.map((f) => [f.file, f.reason]), [["src/auth/login.ts", "auth or security"], ["package.json", "dependencies"], ["db/migrations/001.sql", "data migration or schema"]])
})

test("impact CLI: exit 0 inline, 1 propose, 2 when there is nothing to rate or a bad rating", () => {
  const root = tmp()
  assert.equal(run("impact/scripts/impact.mjs", ["--criticality", "low", "--files", "src/a.ts"], root).status, 0)
  const high = run("impact/scripts/impact.mjs", ["--files", "src/billing/charge.ts"], root)
  assert.equal(high.status, 1)
  assert.match(high.stdout, /^tier: high · route: propose\n- src\/billing\/charge.ts: money \(high\)/)
  assert.equal(run("impact/scripts/impact.mjs", [], root).status, 2)
  assert.equal(run("impact/scripts/impact.mjs", ["--criticality", "huge"], root).status, 2)
})

const LIVING = "# sessions\n\n## Requirements\n\n### Requirement: Paging\nShows 50 rows per page.\n#### Scenario: Page\n- THEN 50 rows show\n\n### Requirement: Sorting\nSorts by date.\n"

test("sync: applyDelta adds, replaces and removes requirements by name; conflicts are reported", () => {
  const delta = `${DELTA}\n## MODIFIED Requirements\n### Requirement: Paging\nShows 100 rows per page.\n#### Scenario: Page\n- THEN 100 rows show\n\n## REMOVED Requirements\n### Requirement: Sorting\nReplaced by filters.\n`
  const r = applyDelta(LIVING, delta, "sessions")
  assert.deepEqual(r.conflicts, [])
  assert.equal(r.text, "# sessions\n\n## Requirements\n\n### Requirement: Paging\nShows 100 rows per page.\n#### Scenario: Page\n- THEN 100 rows show\n\n### Requirement: CSV export\nAdmins export the table as CSV.\n#### Scenario: Export\n- WHEN an admin clicks Export\n- THEN a CSV with 10000 rows downloads\n")
  assert.deepEqual(applyDelta(LIVING, "## REMOVED Requirements\n### Requirement: Ghost\n## ADDED Requirements\n### Requirement: Paging\n#### Scenario: x\n", "sessions").conflicts, [
    "sessions: REMOVED requirement not in the living spec: Ghost",
    "sessions: ADDED requirement already in the living spec: Paging",
  ])
  assert.match(applyDelta(null, DELTA, "sessions").text, /^# sessions\n\n## Requirements\n\n### Requirement: CSV export\n/)
})

test("sync: refuses with open tasks and writes nothing; once done, writes specs and moves the change", () => {
  const root = tmp()
  change(root)
  const refused = run("sync/scripts/sync.mjs", ["csv-export"], root)
  assert.equal(refused.status, 1)
  assert.match(refused.stdout, /open task docs\/changes\/csv-export\/tasks.md:3/)
  assert.ok(fs.existsSync(path.join(root, "docs/changes/csv-export")) && !fs.existsSync(path.join(root, "docs/specs")))
  write(root, "docs/changes/csv-export/tasks.md", TASKS.replace("- [ ]", "- [x]"))
  assert.deepEqual(sync(root, "csv-export", { dryRun: true }).refused, [])
  assert.ok(fs.existsSync(path.join(root, "docs/changes/csv-export")), "dry run moves nothing")
  const ok = run("sync/scripts/sync.mjs", ["csv-export"], root)
  assert.equal(ok.status, 0, ok.stdout)
  assert.match(fs.readFileSync(path.join(root, "docs/specs/sessions/spec.md"), "utf-8"), /### Requirement: CSV export/)
  assert.ok(fs.existsSync(path.join(root, "docs/completed/csv-export/proposal.md")) && !fs.existsSync(path.join(root, "docs/changes/csv-export")))
  assert.equal(run("sync/scripts/sync.mjs", ["csv-export"], root).status, 2)
})
