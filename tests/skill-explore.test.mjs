// explore's related.mjs: living specs, open and completed changes, and code that mention the request's terms.
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { relatedCode, relatedDocs } from "../skills/explore/scripts/related.mjs"

const SCRIPT = fileURLToPath(new URL("../skills/explore/scripts/related.mjs", import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))
function repo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "explore-"))
  dirs.push(dir)
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), content)
  }
  const git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: dir })
  git("init", "-q")
  git("add", ".")
  git("commit", "-qm", "init")
  return dir
}

const FILES = {
  "docs/specs/sessions/spec.md": "# sessions\n\n## Requirements\n\n### Requirement: CSV export\nAdmins export sessions.\n\n### Requirement: Paging\n50 rows.\n",
  "docs/specs/billing/spec.md": "# billing\n\n## Requirements\n\n### Requirement: Invoices\nMonthly.\n",
  "docs/changes/date-filter/proposal.md": "# Date filter for sessions\n\n## Why\nFilter the sessions table.\n",
  "docs/completed/csv-export/proposal.md": "# CSV export\n\n## Why\nExport sessions as CSV.\n",
  "src/sessions-table.tsx": "export function SessionsTable() { /* export as CSV */ }\n",
  "src/billing.ts": "export const invoices = []\n",
  "pnpm-lock.yaml": "sessions: csv\n",
}

test("relatedDocs: specs with their matching requirements, open and completed changes", () => {
  const r = relatedDocs(repo(FILES), ["CSV", "sessions"])
  assert.deepEqual(r.specs, [{ path: "docs/specs/sessions/spec.md", matched: ["CSV", "sessions"], requirements: ["CSV export"] }])
  assert.deepEqual(r.open, [{ path: "docs/changes/date-filter", title: "Date filter for sessions", matched: ["sessions"] }])
  assert.deepEqual(r.completed, [{ path: "docs/completed/csv-export", title: "CSV export", matched: ["CSV", "sessions"] }])
})

test("relatedCode: tracked files outside docs and lockfiles, most matching terms first", () => {
  assert.deepEqual(relatedCode(repo(FILES), ["csv", "sessions", "invoices"]), [
    { file: "src/sessions-table.tsx", matched: ["csv", "sessions"] },
    { file: "src/billing.ts", matched: ["invoices"] },
  ])
})

test("CLI: prints each section, --json, and exit 2 without terms", () => {
  const root = repo(FILES)
  const run = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { cwd: root, encoding: "utf-8" })
  const text = run("CSV")
  assert.equal(text.status, 0)
  assert.match(text.stdout, /^living specs \(1\):\n  docs\/specs\/sessions\/spec.md  \[CSV\]  requirements: CSV export\nopen changes, may overlap \(0\):\n  none\ncompleted changes \(1\):/)
  assert.deepEqual(Object.keys(JSON.parse(run("CSV", "--json").stdout)), ["specs", "open", "completed", "code"])
  assert.equal(run().status, 2)
  assert.equal(run("--cwd", root).status, 2)
})
