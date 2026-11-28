import assert from "node:assert/strict"
import test from "node:test"

import { buildCommand, passed } from "../evals/run.mjs"

test("every runtime runs non-interactively through the orchestrate skill", () => {
  for (const runtime of ["claude", "codex", "opencode"]) {
    const [cmd, args] = buildCommand(runtime, "add X")
    assert.equal(cmd, runtime)
    assert.match(args.join(" "), /orchestrate skill.*add X/)
  }
  assert.throws(() => buildCommand("vim", "x"))
})

test("a run passes only when verify passes and the acceptance check (if any) exits 0", () => {
  assert.equal(passed({ verify: "pass", check: null }), true)
  assert.equal(passed({ verify: "pass", check: 0 }), true)
  assert.equal(passed({ verify: "pass", check: 1 }), false)
  assert.equal(passed({ verify: "fail", check: 0 }), false)
  assert.equal(passed({ verify: "unconfigured", check: null }), false)
})
