import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { SECTIONS, checkPlan, planPath } from "../skills/plan-expert/scripts/plan.mjs"

const SCRIPT = fileURLToPath(new URL("../skills/plan-expert/scripts/plan.mjs", import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "plan-")); dirs.push(d); return d }

const COMPLETE = `# Plan: login redirect\n\nSource: https://github.com/o/r/issues/1\n\n${SECTIONS.map((s) => `## ${s}\n${s === "Acceptance criteria" ? "- [ ] Redirects to /home after login" : "N/A"}\n`).join("\n")}`

test("planPath reuses an existing plan for the slug, else dates a new one", () => {
  const root = tmp()
  assert.deepEqual(planPath(root, "Login Redirect!", { date: "2026-12-25" }), { path: "docs/plans/2026-12-25-login-redirect.md", exists: false })
  fs.mkdirSync(path.join(root, "docs/plans"), { recursive: true })
  fs.writeFileSync(path.join(root, "docs/plans/2026-01-02-login-redirect.md"), "")
  assert.deepEqual(planPath(root, "login-redirect", { date: "2026-12-25" }), { path: "docs/plans/2026-01-02-login-redirect.md", exists: true })
})

test("checkPlan passes a complete plan and names each gap", () => {
  assert.deepEqual(checkPlan(COMPLETE), [])
  const gaps = checkPlan("# Plan\n\n## Overview\nx\n## Acceptance criteria\nworks well\n⚠️ Clarify: which role?\n")
  assert.ok(gaps.includes("missing section: Architecture (write N/A if it doesn't apply)"))
  assert.ok(gaps.includes("no Source: line near the top"))
  assert.ok(gaps.includes("acceptance criteria are not `- [ ]` items"))
  assert.ok(gaps.includes("unresolved: ⚠️ Clarify: which role?"))
  const many = `${COMPLETE}\n## Subtasks\n${"- [ ] task\n".repeat(11)}`
  assert.deepEqual(checkPlan(many), ["11 subtasks: more than 10 suggests splitting the work"])
})

test("CLI: check exits 1 on gaps, 0 when complete; usage error exits 2", () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, "good.md"), COMPLETE)
  fs.writeFileSync(path.join(root, "bad.md"), "# Plan\n")
  assert.equal(spawnSync(process.execPath, [SCRIPT, "check", "good.md"], { cwd: root }).status, 0)
  const bad = spawnSync(process.execPath, [SCRIPT, "check", "bad.md"], { cwd: root, encoding: "utf-8" })
  assert.equal(bad.status, 1)
  assert.match(bad.stdout, /^plan incomplete:\n- missing section: Overview/)
  assert.match(spawnSync(process.execPath, [SCRIPT, "path", "x", "--date", "2026-12-25"], { cwd: root, encoding: "utf-8" }).stdout, /^docs\/plans\/2026-12-25-x\.md\n$/)
  assert.equal(spawnSync(process.execPath, [SCRIPT], { cwd: root }).status, 2)
})
