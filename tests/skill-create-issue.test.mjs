import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { checkBody, preflight, templateSections } from "../skills/create-issue/scripts/issue.mjs"

const SCRIPT = fileURLToPath(new URL("../skills/create-issue/scripts/issue.mjs", import.meta.url))
const REPO = fileURLToPath(new URL("..", import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "issue-")); dirs.push(d); return d }

const SECTIONS = ["Expected Behavior", "Current Behavior", "Steps to Reproduce", "Context (Environment)"]
const filled = "## Expected Behavior\nLogin redirects home.\n## Current Behavior\n<!--- what -->\nIt 500s.\n## Steps to Reproduce\n1. Open /login\n2. Submit\n## Context (Environment)\nChrome 120.\n## Possible Solution\n"

test("templateSections reads the project template, skipping the optional Possible Solution", () => {
  assert.deepEqual(templateSections(REPO), SECTIONS)
  assert.deepEqual(templateSections(tmp()), SECTIONS)
})

test("checkBody passes a filled body and names empty, missing and placeholder sections", () => {
  assert.deepEqual(checkBody(filled, SECTIONS), [])
  const gaps = checkBody("## Expected Behavior\n<!--- Tell us -->\n## Steps to Reproduce\n1. Open\n2.\n3.\n## Context (Environment)\nx\n", SECTIONS)
  assert.deepEqual(gaps, ["empty section: Expected Behavior", "missing section: Current Behavior", "placeholder steps left in: Steps to Reproduce"])
})

test("preflight reports missing gh, missing auth and missing origin", () => {
  const ok = { status: 0, stdout: "git@github.com:o/r.git\n" }
  assert.deepEqual(preflight(".", () => ok), { problems: [], repo: "git@github.com:o/r.git" })
  const noGh = preflight(".", (cmd) => (cmd === "gh" ? { error: new Error("ENOENT"), status: null } : { status: 1 }))
  assert.deepEqual(noGh.problems, ["gh is not installed (https://cli.github.com)", "no origin remote to file the issue against"])
  const noAuth = preflight(".", (cmd, args) => (args[0] === "auth" ? { status: 1 } : ok))
  assert.deepEqual(noAuth.problems, ["gh is not authenticated: run `! gh auth login`"])
})

test("CLI: check exits 0 when complete, 1 when not; usage error exits 2", () => {
  const root = tmp()
  fs.writeFileSync(path.join(root, "ok.md"), filled)
  fs.writeFileSync(path.join(root, "bad.md"), "## Expected Behavior\n")
  assert.equal(spawnSync(process.execPath, [SCRIPT, "check", "ok.md"], { cwd: root }).status, 0)
  assert.match(spawnSync(process.execPath, [SCRIPT, "check", "bad.md"], { cwd: root, encoding: "utf-8" }).stdout, /^not ready:\n- empty section: Expected Behavior/)
  assert.equal(spawnSync(process.execPath, [SCRIPT], { cwd: root }).status, 2)
})
