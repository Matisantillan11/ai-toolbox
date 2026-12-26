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

test("every runtime reports machine-readable output, so its usage can be parsed", () => {
  assert.match(buildCommand("claude", "x")[1].join(" "), /--output-format json/)
  assert.match(buildCommand("codex", "x")[1].join(" "), /--json/)
  assert.match(buildCommand("opencode", "x")[1].join(" "), /--format json/)
})

test("a run passes only when verify passes and the acceptance check (if any) exits 0", () => {
  assert.equal(passed({ verify: "pass", check: null }), true)
  assert.equal(passed({ verify: "pass", check: 0 }), true)
  assert.equal(passed({ verify: "pass", check: 1 }), false)
  assert.equal(passed({ verify: "fail", check: 0 }), false)
  assert.equal(passed({ verify: "unconfigured", check: null }), false)
})
