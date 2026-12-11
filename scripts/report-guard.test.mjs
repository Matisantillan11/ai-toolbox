import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { needsCheck, readTranscript, reportProblems } from "../hooks/report-guard.mjs"
import { readStamp, treeFingerprint } from "../skills/verify-task/scripts/verify.mjs"

const VERIFY = fileURLToPath(new URL("../skills/verify-task/scripts/verify.mjs", import.meta.url))
const HOOK = fileURLToPath(new URL("../hooks/report-guard.mjs", import.meta.url))

const REPORT = "## Changes\na.ts\n## Verification\nVERIFY: PASS\n## Acceptance criteria\n- ✅ x\n## Open risks\nNone\n## Memory\nNothing new"
const prompt = (text) => ({ type: "user", message: { content: text } })
const say = (...content) => ({ type: "assistant", message: { content } })
const text = (t) => ({ type: "text", text: t })
const tool = (name, file_path) => ({ type: "tool_use", name, input: file_path ? { file_path } : {} })
const result = () => ({ type: "user", message: { content: [{ type: "tool_result", content: "ok" }] } })
const jsonl = (records) => records.map((r) => JSON.stringify(r)).join("\n")

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "report-guard-"))
  const git = (...args) => spawnSync("git", args, { cwd: dir, encoding: "utf-8" })
  git("init", "-q")
  fs.writeFileSync(path.join(dir, "a.txt"), "1")
  fs.mkdirSync(path.join(dir, ".ai-toolbox"))
  fs.writeFileSync(path.join(dir, ".ai-toolbox", "project.json"), JSON.stringify({ verify: { ok: "true" } }))
  return dir
}

test("reads the session's latest intent and what the current turn edited or delegated", () => {
  const transcript = jsonl([
    prompt("add X"), say(text("[ai-toolbox] intent=implementation\nPlan: …")),
    prompt("yes, go"), say(tool("Edit", "src/a.ts"), tool("Agent")), result(), { ...prompt("skill body"), isMeta: true }, say(text(REPORT)),
  ])
  assert.deepEqual(readTranscript(transcript), { intent: "implementation", editedFiles: ["src/a.ts"], delegated: true, lastText: REPORT })
  assert.deepEqual(readTranscript(jsonl([prompt("x"), say(tool("Edit", "a.ts")), prompt("thanks"), say(text("np"))])).editedFiles, [])
})

test("tagged code-change turns are checked when they edit or delegate; untagged ones when they edit non-doc files", () => {
  const turn = { intent: "refactor", editedFiles: [], delegated: false }
  assert.equal(needsCheck(turn), false)
  assert.equal(needsCheck({ ...turn, delegated: true }), true)
  assert.equal(needsCheck({ ...turn, editedFiles: ["README.md"] }), true)
  assert.equal(needsCheck({ ...turn, intent: "code_review", editedFiles: ["a.ts"] }), false)
  assert.equal(needsCheck({ intent: null, editedFiles: ["docs/plans/x.md", "notes.txt"], delegated: true }), false)
  assert.equal(needsCheck({ intent: null, editedFiles: ["src/a.ts"], delegated: false }), true)
})

test("names the missing sections, a stale verification, and a missing intent tag", () => {
  const reason = reportProblems({ intent: "bug_fix", editedFiles: ["a.ts"], delegated: false, lastText: "## Changes\nx", stamp: { tree: "old" }, tree: "new" })
  assert.match(reason, /## Verification, ## Acceptance criteria, ## Open risks, ## Memory/)
  assert.match(reason, /has not run on the current working tree/)
  assert.doesNotMatch(reason, /without an \[ai-toolbox\] intent/)
  assert.match(reportProblems({ intent: null, editedFiles: ["a.ts"], delegated: false, lastText: "", stamp: null, tree: "t" }), /without an \[ai-toolbox\] intent/)
  assert.equal(reportProblems({ intent: "bug_fix", editedFiles: ["a.ts"], delegated: false, lastText: REPORT, stamp: { tree: "t" }, tree: "t" }), null)
})

test("verify.mjs stamps the tree it verified; any later edit makes the stamp stale", () => {
  const dir = repo()
  assert.equal(spawnSync("node", [VERIFY, "--cwd", dir], { encoding: "utf-8" }).status, 0)
  assert.equal(readStamp(dir).status, "pass")
  assert.equal(readStamp(dir).tree, treeFingerprint(dir))
  fs.writeFileSync(path.join(dir, "new.txt"), "untracked counts too")
  assert.notEqual(readStamp(dir).tree, treeFingerprint(dir))
  assert.equal(spawnSync("git", ["diff", "--cached", "--name-only"], { cwd: dir, encoding: "utf-8" }).stdout, "", "the user's index is untouched")
})

test("hook blocks once with the reason, then lets the stop through", () => {
  const dir = repo()
  const transcript = path.join(dir, "..", `${path.basename(dir)}.jsonl`)
  fs.writeFileSync(transcript, jsonl([prompt("fix it"), say(text("[ai-toolbox] intent=bug_fix")), say(tool("Edit", "a.txt")), result(), say(text("Fixed."))]))
  const run = (extra) => spawnSync("node", [HOOK], { input: JSON.stringify({ transcript_path: transcript, cwd: dir, ...extra }), encoding: "utf-8" })

  const blocked = run({})
  assert.equal(blocked.status, 0)
  assert.equal(JSON.parse(blocked.stdout).decision, "block")
  assert.equal(run({ stop_hook_active: true }).stdout, "")

  spawnSync("node", [VERIFY, "--cwd", dir])
  assert.equal(run({ last_assistant_message: REPORT }).stdout, "")
})
