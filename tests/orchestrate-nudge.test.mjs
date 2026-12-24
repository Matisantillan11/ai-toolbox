import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { NUDGE, shouldNudge } from "../hooks/orchestrate-nudge.mjs"

const HOOK = fileURLToPath(new URL("../hooks/orchestrate-nudge.mjs", import.meta.url))
const run = (raw) => spawnSync("node", [HOOK], { input: raw, encoding: "utf8" })
const prompt = (text) => run(JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: text }))

// The output shape both Claude Code and Codex parse (Codex rejects unknown fields).
const nudged = (text) => {
  const r = prompt(text)
  assert.equal(r.status, 0)
  assert.deepEqual(JSON.parse(r.stdout), { hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: NUDGE } }, text)
}
const silent = (text) => {
  const r = prompt(text)
  assert.equal(r.status, 0)
  assert.equal(r.stdout, "", text)
}

test("the nudge names the orchestrate skill for both agents", () => {
  assert.match(NUDGE, /`orchestrate` skill/)
  assert.match(NUDGE, /\$orchestrate/)
})

test("nudges on GitHub issues and PRs", () => {
  nudged("Work on #42")
  nudged("https://github.com/Matisantillan11/ai-toolbox/issues/12")
  nudged("take issue 7")
})
test("nudges on English engineering verbs", () => {
  nudged("Fix the broken login redirect")
  nudged("refactor the table filters")
  nudged("implement dark mode")
})
test("nudges on Spanish engineering verbs, including words ending in an accent", () => {
  nudged("arreglá el tipado de los cambios")
  nudged("Revisá los cambios sin commitear")
  nudged("corregí el tipado")
  nudged("hacé una revisión del módulo")
})
test("nudges on a request that ends in a question mark", () => nudged("¿podés arreglar el login?"))
test('treats "when" / "cuándo" as a question only with a question mark', () => {
  silent("When do we deploy the build?")
  silent("¿Cuándo corren los tests?")
  nudged("When the build fails, fix it")
  nudged("Cuando falle el build, arreglalo")
})

test("stays silent when a skill is already named", () => {
  silent("use the code-review skill on this")
  silent("usá la skill de verify-task")
  silent("use ai-toolbox:security-auditor on the diff")
  silent("$a11y-auditor the button component")
})
test("stays silent on questions, slash commands and non-engineering prompts", () => {
  silent("how do I run the tests?")
  silent("¿Cómo funciona el deploy?")
  silent("/orchestrate fix the login")
  silent("qué hora es en Buenos Aires?")
  silent("update the fixture")
  silent("")
})

test("shouldNudge works without the skills folder (names list empty)", () => {
  assert.equal(shouldNudge("fix the code-review skill", []), true)
  assert.equal(shouldNudge("fix the code-review skill", ["code-review"]), false)
})

test("malformed input exits 0 with no output", () => {
  const r = run("{not json")
  assert.equal(r.status, 0)
  assert.equal(r.stdout, "")
})
