import assert from "node:assert/strict"
import test from "node:test"

import { buildCommand, passed, pluginId } from "../evals/run.mjs"

test("every runtime runs non-interactively through the orchestrate skill", () => {
  for (const runtime of ["claude", "codex", "opencode"]) {
    const [cmd, args] = buildCommand(runtime, "add X")
    assert.equal(cmd, runtime)
    assert.match(args.join(" "), /orchestrate skill.*add X/)
  }
  assert.throws(() => buildCommand("vim", "x"))
})

test("the control run disables the toolbox plugin and doesn't name it; other runtimes can't run it", () => {
  const args = buildCommand("claude", "add X", undefined, false)[1]
  assert.deepEqual(JSON.parse(args[args.indexOf("--settings") + 1]), { enabledPlugins: { [pluginId()]: false } })
  assert.equal(pluginId(), "ai-toolbox@ai-toolbox")
  assert.ok(!args.includes("--plugin-dir"))
  assert.doesNotMatch(args.join(" "), /orchestrate|ai-toolbox skill/)
  assert.match(args.join(" "), /add X/)
  assert.throws(() => buildCommand("codex", "x", undefined, false), /only supported for claude/)
})

test("claude loads the toolbox from the checkout under test, not the installed plugin", () => {
  const args = buildCommand("claude", "x", "/tmp/toolbox")[1]
  assert.equal(args[args.indexOf("--plugin-dir") + 1], "/tmp/toolbox")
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
