// frontend-craft's ui-scan.mjs: generic design tells, overload and trust gaps in UI source.
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { declaredPx, scanText } from "../skills/frontend-craft/scripts/ui-scan.mjs"

const SCRIPT = fileURLToPath(new URL("../skills/frontend-craft/scripts/ui-scan.mjs", import.meta.url))
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ui-scan-"))
after(() => fs.rmSync(dir, { recursive: true, force: true }))
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf-8" })

const cases = [
  ["gradient-text", 'export const H = () => (\n  <h1 className="bg-gradient-to-r bg-clip-text text-transparent">Hi</h1>\n)\n', 2],
  ["glass-glow", 'const a = 1\n<div className="backdrop-blur-md bg-white/10">x</div>\n', 2],
  ["side-stripe", 'const a = 1\n<li className="border-l-4 border-blue-500 pl-3">x</li>\n', 2],
  ["emoji-icon", "const a = 1\n<span>🚀 Launch</span>\n", 2],
  ["boilerplate-copy", "const a = 1\n<p>Unlock the power of your data</p>\n", 2],
  ["arbitrary-px", 'const a = 1\n<div className="mt-[13px]">x</div>\n', 2],
  ["raw-error", "const a = 1\n<pre>{error.stack}</pre>\n", 2],
  ["nested-card", "<Card>\n  <Card>x</Card>\n</Card>\n", 2],
  ["blank-no-rel", 'const a = 1\n<a href="https://x.dev" target="_blank">Docs</a>\n', 2],
  ["password-type", 'const a = 1\n<input name="password" type="text" />\n', 2],
  ["double-submit", 'async function save() { await fetch("/x") }\n<button type="submit">Save</button>\n', 2],
  ["font-size-overload", '<p className="text-xs text-sm text-base text-lg text-xl text-2xl text-3xl text-4xl">x</p>\n', 1],
  ["color-overload", '<p className="text-red-500 text-blue-500 text-green-500 text-gray-500 text-pink-500 text-cyan-500 text-amber-500 text-lime-500 text-teal-500">x</p>\n', 1],
]

for (const [rule, source, line] of cases) {
  test(`ui-scan reports ${rule} at its line`, () => {
    const f = scanText(source).find((x) => x.rule === rule)
    assert.ok(f, `expected ${rule}, got ${JSON.stringify(scanText(source))}`)
    assert.equal(f.line, line)
  })
}

test("ui-scan: pixel values DESIGN.md declares are the scale, not arbitrary", () => {
  const source = '<p className="text-[13px] mt-[13px]">x</p>\n<p className="text-[15px]">y</p>\n'
  const scale = declaredPx("| caption | `text-[13px] text-muted-foreground` |\nfontSize: 32px\n")
  assert.deepEqual([...scale], ["13px", "32px"])
  assert.deepEqual(scanText(source, { scale }).map((f) => [f.rule, f.line]), [["arbitrary-px", 2]])
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ui-scale-"))
  fs.mkdirSync(path.join(root, ".git"))
  fs.mkdirSync(path.join(root, "app/ui"), { recursive: true })
  fs.writeFileSync(path.join(root, "DESIGN.md"), "caption: 13px\n")
  fs.writeFileSync(path.join(root, "app/ui/a.tsx"), source)
  const r = JSON.parse(run(root, "--json").stdout)
  fs.rmSync(root, { recursive: true, force: true })
  assert.deepEqual(r.findings.map((f) => [f.rule, f.line]), [["arbitrary-px", 2]])
})

test("ui-scan stays silent on clean, specific UI", () => {
  const clean = `export function Invite({ onSave }) {
  return (
    <Card>
      <h2 className="text-lg font-semibold">Invite a teammate</h2>
      <a href="https://docs.tack.dev" target="_blank" rel="noopener noreferrer">How invites work</a>
      <input name="password" type="password" autoComplete="new-password" />
      <button type="submit" disabled={pending}>Send invite</button>
    </Card>
  )
}
async function save() { await fetch("/invites") }
`
  assert.deepEqual(scanText(clean), [])
})

test("ui-scan CLI: exit 1 with findings (text and --json), 0 when clean, 2 on usage errors", () => {
  fs.writeFileSync(path.join(dir, "bad.tsx"), 'const a = 1\n<h1 className="bg-clip-text text-transparent">x</h1>\n')
  fs.writeFileSync(path.join(dir, "notes.md"), "not UI")
  const text = run(dir)
  assert.equal(text.status, 1)
  assert.match(text.stdout, /bad\.tsx:2  p3 generic\/gradient-text  gradient text/)
  const json = JSON.parse(run(dir, "--json").stdout)
  assert.equal(json.files, 1)
  assert.deepEqual(Object.keys(json.findings[0]), ["file", "line", "rule", "lens", "severity", "message", "snippet"])
  fs.writeFileSync(path.join(dir, "bad.tsx"), "<p>Send invite</p>\n")
  assert.equal(run(dir).status, 0)
  assert.equal(run(path.join(dir, "missing")).status, 2)
  assert.equal(run(path.join(dir, "notes.md")).status, 2)
  assert.equal(run("--level").status, 2)
})
