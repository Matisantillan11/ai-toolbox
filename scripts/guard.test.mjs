import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { checkToolCall } from "../hooks/guard-core.mjs"

const cwd = "/work/project"
const bash = (command) => checkToolCall({ tool: "Bash", input: { command }, cwd })

test("blocks git history writes and PR creation", () => {
  for (const cmd of [
    "git commit -m x",
    "git -C sub commit -am x",
    "git add . && git commit -m wip",
    "git push origin main",
    "git push --force",
    "git reset --hard HEAD~1",
    "git clean -fd",
    "git branch -D feature",
    "git stash drop",
    "git rebase main",
    "gh pr create --draft",
  ]) assert.ok(bash(cmd), `should block: ${cmd}`)
})

test("allows everyday git and shell commands", () => {
  for (const cmd of [
    "git status",
    "git diff HEAD",
    "git checkout -b feat/x",
    "git log --oneline -5",
    "git add src/a.ts",
    "git reset HEAD src/a.ts",
    "pnpm test",
    "rm -rf node_modules",
    "rm -rf ./dist build/tmp",
    "rm file.txt",
    "cat .env.example",
    "grep -r commit src",
  ]) assert.equal(bash(cmd), null, `should allow: ${cmd}`)
})

test("blocks secrets in file tools and shell commands", () => {
  assert.ok(checkToolCall({ tool: "Read", input: { file_path: "/work/project/.env" }, cwd }))
  assert.ok(checkToolCall({ tool: "edit", input: { filePath: "apps/web/.env.local" }, cwd }))
  assert.equal(checkToolCall({ tool: "Read", input: { file_path: "/work/project/.env.example" }, cwd }), null)
  assert.equal(checkToolCall({ tool: "Read", input: { file_path: "/work/project/src/env.ts" }, cwd }), null)
  assert.ok(bash("cat .env"))
  assert.ok(bash("source ./.env.production && pnpm build"))
  assert.ok(checkToolCall({ tool: "shell", input: { command: ["bash", "-lc", "cat .env"] }, cwd }))
})

test("blocks recursive rm outside the working directory", () => {
  for (const cmd of ["rm -rf /", "rm -rf ~", "rm -rf ~/Documents", "rm -r ../other", "rm -rf .", "rm -rf *", "rm -rf /tmp/x"]) {
    assert.ok(bash(cmd), `should block: ${cmd}`)
  }
})

test("hook exits 2 with the reason on stderr and stays silent on stdout", () => {
  const hook = fileURLToPath(new URL("../hooks/guard.mjs", import.meta.url))
  const run = (payload, env = {}) =>
    spawnSync("node", [hook], { input: JSON.stringify(payload), encoding: "utf-8", env: { ...process.env, ...env } })

  const blocked = run({ tool_name: "Bash", tool_input: { command: "git push" }, cwd })
  assert.equal(blocked.status, 2)
  assert.match(blocked.stderr, /ai-toolbox guard/)
  assert.equal(blocked.stdout, "")

  assert.equal(run({ tool_name: "Bash", tool_input: { command: "ls" }, cwd }).status, 0)
  assert.equal(run({ tool_name: "Bash", tool_input: { command: "git push" }, cwd }, { AI_TOOLBOX_GUARD: "off" }).status, 0)
})
