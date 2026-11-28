import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { resolveChecks, runChecks } from "../skills/verify-task/scripts/verify.mjs"

const VERIFY = fileURLToPath(new URL("../skills/verify-task/scripts/verify.mjs", import.meta.url))

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "verify-"))
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), typeof content === "string" ? content : JSON.stringify(content))
  }
  return dir
}

test("infers checks from package.json in a fixed order with the lockfile's package manager", () => {
  const dir = project({
    "package.json": { scripts: { build: "x", test: "x", "check:lint": "x", "check:types": "x", "check:format": "x", dev: "x" } },
    "pnpm-lock.yaml": "",
  })
  assert.deepEqual(resolveChecks(dir).checks, [
    { name: "types", command: "pnpm run check:types" },
    { name: "lint", command: "pnpm run check:lint" },
    { name: "format", command: "pnpm run check:format" },
    { name: "test", command: "pnpm run test" },
    { name: "build", command: "pnpm run build" },
  ])
})

test("ignores npm's placeholder test script", () => {
  const dir = project({ "package.json": { scripts: { test: 'echo "Error: no test specified" && exit 1' } } })
  assert.deepEqual(resolveChecks(dir).checks, [])
})

test("project.json overrides inference", () => {
  const dir = project({
    "package.json": { scripts: { test: "x" } },
    ".ai-toolbox/project.json": { verify: { test: "pytest -q" } },
  })
  assert.deepEqual(resolveChecks(dir), { source: ".ai-toolbox/project.json", checks: [{ name: "test", command: "pytest -q" }] })
})

test("verdict comes from exit codes and every check runs even after a failure", () => {
  const dir = project({ ".ai-toolbox/project.json": { verify: { lint: "echo bad >&2; exit 3", test: "echo ok" } } })
  const report = runChecks(dir)
  assert.equal(report.status, "fail")
  assert.deepEqual(report.checks.map((c) => [c.name, c.exitCode]), [["lint", 3], ["test", 0]])
  assert.match(report.checks[0].outputTail, /bad/)
  assert.equal(report.checks[1].outputTail, "")
})

test("CLI exits 0 on pass, 1 on fail, 2 when nothing can be verified", () => {
  const run = (dir) => spawnSync("node", [VERIFY, "--cwd", dir], { encoding: "utf-8" })
  const pass = run(project({ ".ai-toolbox/project.json": { verify: { test: "true" } } }))
  assert.equal(pass.status, 0)
  assert.match(pass.stdout, /VERIFY: PASS/)
  assert.equal(run(project({ ".ai-toolbox/project.json": { verify: { test: "false" } } })).status, 1)
  const none = run(project({}))
  assert.equal(none.status, 2)
  assert.match(none.stdout, /UNCONFIGURED/)
})
