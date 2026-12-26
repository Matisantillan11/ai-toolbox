import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { findBase, unslop } from "../skills/unslop/scripts/unslop.mjs"

const SCRIPT = fileURLToPath(new URL("../skills/unslop/scripts/unslop.mjs", import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf-8" })
const write = (cwd, rel, text) => { fs.mkdirSync(path.dirname(path.join(cwd, rel)), { recursive: true }); fs.writeFileSync(path.join(cwd, rel), text) }

/** main ← develop (1 commit) ← feature (1 commit), so develop is the closest base. */
function repo() {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "unslop-"))
  dirs.push(cwd)
  git(cwd, "init", "-q", "-b", "main")
  write(cwd, "src/a.js", "export const a = 1\n")
  git(cwd, "add", "."); git(cwd, "commit", "-qm", "init")
  git(cwd, "switch", "-qc", "develop")
  write(cwd, "src/old.js", "console.log('from develop')\n")
  git(cwd, "add", "."); git(cwd, "commit", "-qm", "develop")
  git(cwd, "switch", "-qc", "feature")
  write(cwd, "src/b.js", "// now handles nulls\nexport const b = (x) => x ?? 0\n")
  git(cwd, "add", "."); git(cwd, "commit", "-qm", "feature")
  return cwd
}

test("findBase picks the closest base branch, and none on a base branch", () => {
  const cwd = repo()
  assert.equal(findBase(cwd).ref, "develop")
  assert.equal(findBase(cwd, "main").ref, "main")
  git(cwd, "switch", "-q", "main")
  assert.equal(findBase(cwd), null)
})

test("unslop scopes committed, uncommitted and untracked work and flags noise in it only", () => {
  const cwd = repo()
  write(cwd, "src/a.js", "export const a = 1\n// const unused = 2;\nconsole.log(a)\n")
  write(cwd, "src/c.js", "write(\"console.log('in a string')\")\n")
  write(cwd, "skills/v/scripts/verify.mjs", "")
  write(cwd, "docs/x.md", "Run `scripts/missing.mjs`, `src/a.js` or another skill's `scripts/verify.mjs`.\n")
  const r = unslop(cwd)
  assert.deepEqual(r.files.sort(), ["docs/x.md", "skills/v/scripts/verify.mjs", "src/a.js", "src/b.js", "src/c.js"])
  assert.deepEqual(r.findings.map((f) => `${f.file}:${f.line} ${f.kind}`).sort(), [
    "docs/x.md:1 missing path",
    "src/a.js:2 commented-out code",
    "src/a.js:3 debug",
    "src/b.js:1 narration",
  ])
})

test("CLI reports the scope and exits 0 with findings; usage error exits 2", () => {
  const cwd = repo()
  const r = spawnSync(process.execPath, [SCRIPT], { cwd, encoding: "utf-8" })
  assert.equal(r.status, 0)
  assert.match(r.stdout, /^scope: develop \(merge-base [0-9a-f]{7}\) · 1 files\n  src\/b\.js\nflagged \(1\):\n  src\/b\.js:1  narration/)
  assert.equal(spawnSync(process.execPath, [SCRIPT, "--bogus"], { cwd }).status, 2)
  assert.equal(spawnSync(process.execPath, [SCRIPT], { cwd: os.tmpdir() }).status, 2)
})
