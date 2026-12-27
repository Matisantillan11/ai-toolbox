import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { context } from "../skills/orchestrate/scripts/context.mjs"

const SCRIPT = fileURLToPath(new URL("../skills/orchestrate/scripts/context.mjs", import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orch-"))
  dirs.push(dir)
  const git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: dir })
  git("init", "-q", "-b", "main")
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# x\n")
  fs.mkdirSync(path.join(dir, "docs/changes/csv-export"), { recursive: true })
  fs.writeFileSync(path.join(dir, "docs/changes/csv-export/proposal.md"), "")
  git("add", ".")
  git("commit", "-qm", "init")
  return { dir, git }
}

test("on the default branch it says to branch first; on a feature branch it doesn't", () => {
  const { dir, git } = repo()
  fs.writeFileSync(path.join(dir, "new.txt"), "")
  const c = context(dir)
  assert.deepEqual({ ...c, repo: undefined }, {
    repo: undefined, branch: "main", defaultBranch: "main", needsBranch: true, changedFiles: 1,
    instructions: "AGENTS.md", checks: "none configured", changes: ["csv-export"],
  })
  git("switch", "-qc", "fix/x")
  assert.equal(context(dir).needsBranch, false)
})

test("CLI prints the branch decision and exits 2 outside git", () => {
  const { dir } = repo()
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: "utf-8" })
  assert.equal(r.status, 0)
  assert.match(r.stdout, /branch: main · default: main · on the default branch: create/)
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "orch-none-"))
  dirs.push(outside)
  assert.equal(spawnSync(process.execPath, [SCRIPT], { cwd: outside }).status, 2)
})
