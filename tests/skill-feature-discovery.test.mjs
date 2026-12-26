import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { checkSpec, specPath } from "../skills/feature-discovery/scripts/spec.mjs"

const SCRIPT = fileURLToPath(new URL("../skills/feature-discovery/scripts/spec.mjs", import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "spec-")); dirs.push(d); return d }

const GOOD = `# Spec: export\n\n## Summary\nCSV export.\n## Problem\nManual copy.\n## Functional requirements\n- FR-01: Admins export up to 10000 rows as CSV.\n## Business rules\n- BR-01: Only admins export.\n## Acceptance criteria\n- [ ] Export of 10000 rows finishes in under 5 s (FR-01).\n`

test("specPath reuses an existing spec for the slug, else dates a new one", () => {
  const root = tmp()
  assert.deepEqual(specPath(root, "CSV Export", { date: "2026-12-25" }), { path: "docs/specs/2026-12-25-csv-export.md", exists: false })
  fs.mkdirSync(path.join(root, "docs/specs"), { recursive: true })
  fs.writeFileSync(path.join(root, "docs/specs/2026-03-01-csv-export.md"), "")
  assert.equal(specPath(root, "csv-export").path, "docs/specs/2026-03-01-csv-export.md")
})

test("checkSpec passes a testable spec and flags vague wording, missing sections and unknown ids", () => {
  assert.deepEqual(checkSpec(GOOD), [])
  const gaps = checkSpec("## Summary\nx\n## Functional requirements\n- FR-01: Export is fast and user-friendly.\n- FR-01: Again.\n## Acceptance criteria\n- [ ] Works well (FR-02).\n## Out of scope\n- Simple things, etc.\n")
  assert.deepEqual(gaps, [
    "missing section: Problem",
    "duplicate id: FR-01",
    "referenced but not defined: FR-02",
    "vague, add a number or a concrete rule: - FR-01: Export is fast and user-friendly.",
    "vague, add a number or a concrete rule: - [ ] Works well (FR-02).",
  ])
})

test("CLI: check exits 1 on gaps and 0 when ready; usage error exits 2", () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, "good.md"), GOOD)
  fs.writeFileSync(path.join(root, "bad.md"), "# x\n")
  assert.match(spawnSync(process.execPath, [SCRIPT, "check", "good.md"], { cwd: root, encoding: "utf-8" }).stdout, /spec ready for plan-expert/)
  assert.equal(spawnSync(process.execPath, [SCRIPT, "check", "bad.md"], { cwd: root }).status, 1)
  assert.equal(spawnSync(process.execPath, [SCRIPT], { cwd: root }).status, 2)
})
