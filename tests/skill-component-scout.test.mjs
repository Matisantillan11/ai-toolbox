import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { inventory, variantKeys } from "../skills/component-scout/scripts/inventory.mjs"

const SCRIPT = fileURLToPath(new URL("../skills/component-scout/scripts/inventory.mjs", import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scout-"))
  dirs.push(dir)
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), content)
  }
  return dir
}

test("variantKeys reads the top-level keys of cva variants, not their values", () => {
  const src = `cva("base", { variants: { size: { sm: "h-8", lg: "h-12" }, "tone": { a: "x" } }, defaultVariants: { size: "sm" } })`
  assert.deepEqual(variantKeys(src), ["size", "tone"])
})

test("inventories components and POCs with variants, sub-parts, story and spec", () => {
  const dir = project({
    "DESIGN.md": "---\ncolors: {}\n---\n# Design\n",
    "components/ui/card/card.component.tsx": "export const Card = createNamespaceComponent(Root, { Header, Body: CardBody })",
    "components/ui/card/card.stories.tsx": "",
    "components/ui/button/button-variants.constants.ts": "export const v = cva('', { variants: { intent: { primary: '' } } })",
    "components/ui/button/button.spec.tsx": "",
    "components/ui/combobox/ComboboxCore.tsx": "",
    "app/_pocs/checkout/checkout.tsx": "",
  })
  const inv = inventory(dir)
  assert.equal(inv.uiDir, "components/ui")
  assert.equal(inv.design, "canonical")
  const byName = Object.fromEntries(inv.components.map((c) => [c.name, c]))
  assert.deepEqual(byName.card.subParts, ["Header", "Body"])
  assert.equal(byName.card.story, true)
  assert.equal(byName.card.spec, false)
  assert.deepEqual(byName.button.variantAxes, ["intent"])
  assert.equal(byName.button.spec, true)
  assert.deepEqual(byName.combobox.subParts, ["ComboboxCore"])
  assert.deepEqual(inv.pocs.map((p) => [p.name, p.path, p.poc]), [["checkout", "app/_pocs/checkout/", true]])
})

test("flat layout (shadcn): one component per file, with its story, spec and cva variants", () => {
  const dir = project({
    "components/ui/button.tsx": "const b = cva('', { variants: { variant: {}, size: {} } })",
    "components/ui/button.stories.tsx": "",
    "components/ui/card.tsx": "",
    "components/ui/card.test.tsx": "",
    "components/ui/index.ts": "export * from './button'",
    "app/page.tsx": "<button>x</button>",
  })
  const inv = inventory(dir)
  assert.deepEqual(inv.components.map((c) => [c.name, c.path, c.variantAxes, c.story, c.spec]), [
    ["button", "components/ui/button.tsx", ["variant", "size"], true, false],
    ["card", "components/ui/card.tsx", [], false, true],
  ])
  assert.deepEqual(inv.rawElements, [{ file: "app/page.tsx:1", tag: "button", component: "components/ui/button.tsx" }])
})

test("CLI prints the table and exits 2 without a UI directory", () => {
  const ok = spawnSync(process.execPath, [SCRIPT], { cwd: project({ "src/components/ui/tag/tag.tsx": "" }), encoding: "utf-8" })
  assert.equal(ok.status, 0)
  assert.match(ok.stdout, /UI directory: src\/components\/ui · DESIGN\.md: missing/)
  assert.match(ok.stdout, /\| tag \| `src\/components\/ui\/tag\/` \| - \| - \| ❌ \| ❌ \|/)
  const none = spawnSync(process.execPath, [SCRIPT], { cwd: project({ "README.md": "" }), encoding: "utf-8" })
  assert.equal(none.status, 2)
})
