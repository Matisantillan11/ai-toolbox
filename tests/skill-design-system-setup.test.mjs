import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { stage } from "../skills/design-system-setup/scripts/stage.mjs"

const SCRIPT = fileURLToPath(new URL("../skills/design-system-setup/scripts/stage.mjs", import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))
function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dss-"))
  dirs.push(dir)
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), content)
  }
  return dir
}

test("no DESIGN.md → design-expert first", () => {
  const s = stage(project({ "package.json": "{}" }))
  assert.equal(s.design, "missing")
  assert.equal(s.next, "design-expert")
  assert.equal(s.storybook, "absent")
})

test("an invalid DESIGN.md stops at design-expert; an existing design-system plan is found", () => {
  const s = stage(project({ "package.json": "{}", "DESIGN.md": "# no front matter\n", "docs/plans/2026-01-01-design-system.md": "" }))
  assert.equal(s.design, "invalid")
  assert.equal(s.next, "design-expert")
  assert.equal(s.plan, "docs/plans/2026-01-01-design-system.md")
})

test("CLI prints the stage and the next step", () => {
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: project({ "package.json": "{}" }), encoding: "utf-8" })
  assert.equal(r.status, 0)
  assert.match(r.stdout, /^DESIGN\.md: missing · Storybook: absent \(score \d+\/\d+\) · plan: none\nnext: design-expert/)
})
