// Scripts that moved deterministic work out of the model: token extraction, contrast, sinks, project scan,
// acceptance criteria and native-element detection.
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { compare, cssVars, extract } from "../skills/design-expert/scripts/extract-tokens.mjs"
import { contrast, contrastPairs, detectStack, parseColor } from "../skills/a11y-auditor/scripts/a11y-context.mjs"
import { sinkScan } from "../skills/security-auditor/scripts/sink-scan.mjs"
import { detect } from "../skills/init-project/scripts/detect.mjs"
import { extractCriteria, findChange } from "../skills/verify-task/scripts/criteria.mjs"
import { inventory } from "../skills/component-scout/scripts/inventory.mjs"

const script = (rel) => fileURLToPath(new URL(`../skills/${rel}`, import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))
function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "det-"))
  dirs.push(dir)
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), typeof content === "string" ? content : JSON.stringify(content))
  }
  return dir
}
const gitRepo = (files) => {
  const dir = project(files)
  const git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: dir })
  git("init", "-q", "-b", "main")
  git("commit", "-q", "--allow-empty", "-m", "init")
  return { dir, git }
}

const CSS = `@layer base {\n  :root {\n    --background: #ffffff;\n    --foreground: #0a0a0a;\n    --primary: 222 47% 11%;\n    --primary-foreground: #fafafa;\n    --muted: #ffffff;\n    --muted-foreground: #cccccc;\n    --radius: 0.5rem;\n  }\n  .dark {\n    --background: #0a0a0a;\n    --foreground: #fafafa;\n  }\n}\n@theme inline {\n  --color-primary: var(--primary);\n}\n`

test("extract-tokens: custom properties with scope, group and file:line; fonts; libraries", () => {
  const dir = project({ "app/globals.css": CSS, "app/layout.tsx": 'import { Inter, Roboto_Mono } from "next/font/google"', "package.json": { dependencies: { tailwindcss: "^4.0.0", "lucide-react": "1", react: "19" } } })
  const vars = cssVars(dir)
  assert.deepEqual(vars.find((v) => v.name === "--background" && v.scope === "light"), { name: "--background", value: "#ffffff", scope: "light", group: "colors", source: "app/globals.css:3" })
  assert.equal(vars.find((v) => v.name === "--background" && v.scope === "dark").source, "app/globals.css:12")
  assert.equal(vars.find((v) => v.name === "--radius").group, "rounded")
  assert.equal(vars.find((v) => v.name === "--color-primary").scope, "theme")
  const r = extract(dir)
  assert.deepEqual(r.fonts.map((f) => f.family), ["Inter", "Roboto Mono"])
  assert.deepEqual(r.libraries, ["tailwindcss@^4.0.0", "lucide-react@1"])
  assert.deepEqual(r.tailwind, { version: "^4.0.0", config: null })
})

test("extract-tokens: compare classifies stale, unconfirmed and new against DESIGN.md", () => {
  const vars = cssVars(project({ "a.css": CSS }))
  const md = `---\ncolors:\n  background: "#fefefe"\n  foreground: "#0a0a0a"\n  brand: "#ff0000"\n  primary: "var(--primary)"\nrounded:\n  md: "0.5rem"\n---\n# x\n`
  const diffs = compare(vars, md)
  assert.deepEqual(diffs.find((d) => d.token === "colors.background"), { token: "colors.background", class: "stale", detail: "DESIGN.md #fefefe · source #ffffff (a.css:3)" })
  assert.equal(diffs.find((d) => d.token === "colors.brand").class, "unconfirmed")
  assert.equal(diffs.find((d) => d.token === "rounded.md").class, "unconfirmed")
  assert.ok(diffs.some((d) => d.token === "--muted-foreground" && d.class === "new"))
  assert.ok(!diffs.some((d) => d.token === "colors.foreground" || d.token === "colors.primary"))
  assert.deepEqual(compare(vars, "# no front matter"), [{ token: "DESIGN.md", class: "off-format", detail: "no YAML front matter" }])
})

test("a11y-context: color parsing and WCAG contrast are exact", () => {
  assert.equal(contrast(parseColor("#000"), parseColor("#ffffff")), 21)
  assert.equal(Math.round(contrast(parseColor("#777777"), parseColor("#fff")) * 100) / 100, 4.48)
  assert.equal(Math.round(contrast(parseColor("rgb(0, 0, 0)"), parseColor("hsl(0 0% 100%)"))), 21)
  assert.equal(Math.round(contrast(parseColor("oklch(1 0 0)"), parseColor("oklch(0 0 0)"))), 21)
  assert.deepEqual(parseColor("0 0% 100%").map((c) => Math.round(c)), [1, 1, 1])
  assert.equal(parseColor("var(--x)"), null)
})

test("a11y-context: pairs every -foreground token, resolves @theme aliases and dark overrides", () => {
  const rows = contrastPairs(cssVars(project({ "a.css": CSS })))
  const get = (scope, bg) => rows.find((r) => r.scope === scope && r.background === bg)
  assert.equal(get("light", "background").ratio, 19.8)
  assert.ok(get("light", "primary").ratio > 15, "bare HSL triplet through the @theme alias")
  assert.equal(get("light", "muted").ratio, 1.61)
  assert.equal(get("dark", "background").ratio, 18.97)
  assert.equal(get("dark", "muted").ratio, 1.61, "dark falls back to light for tokens it doesn't override")
})

test("a11y-context: stack from dependencies; CLI fails on low contrast and rejects bad levels", () => {
  assert.equal(detectStack(project({ "package.json": { dependencies: { next: "15" } } })), "web")
  assert.equal(detectStack(project({ "package.json": { dependencies: { expo: "51", "react-dom": "19" } } })), "web+mobile")
  assert.equal(detectStack(project({ "package.json": { dependencies: { "react-native": "0.76" } } })), "mobile")
  assert.equal(detectStack(project({})), "unknown")
  const dir = project({ "a.css": CSS, "package.json": { dependencies: { next: "15" } } })
  const r = spawnSync(process.execPath, [script("a11y-auditor/scripts/a11y-context.mjs"), "--cwd", dir], { encoding: "utf-8" })
  assert.equal(r.status, 1)
  assert.match(r.stdout, /^stack: web → references\/wcag-checklist\.md/)
  assert.match(r.stdout, /\| light \| muted \| muted-foreground \| 1\.61 \| fail \(< 4\.5\) \| a\.css:8 \|/)
  assert.equal(spawnSync(process.execPath, [script("a11y-auditor/scripts/a11y-context.mjs"), "--cwd", dir, "--level", "A"]).status, 0)
  assert.equal(spawnSync(process.execPath, [script("a11y-auditor/scripts/a11y-context.mjs"), "--level", "B"]).status, 2)
})

test("sink-scan: flags dangerous APIs in changed code, skips tests, comments and safe code", () => {
  const { dir } = gitRepo({
    "src/a.js": 'eval(input)\nel.innerHTML = html\ndb.query(`SELECT * FROM u WHERE id = ${id}`)\nconst t = Math.random().toString(36) // token\nconst ok = 1\n// eval(x)\nconst msg = `next: (update ${plan})`\nsql(`UPDATE users SET name = "${name}"`)\n',
    "src/a.test.js": "eval(x)\n",
    "README.md": "eval(x)\n",
  })
  assert.deepEqual(sinkScan({ cwd: dir }).map((c) => `${c.file}:${c.line} ${c.rule}`), ["src/a.js:1 code-eval", "src/a.js:2 raw-html", "src/a.js:3 sql-concat", "src/a.js:4 insecure-random", "src/a.js:8 sql-concat"])
  const clean = gitRepo({ "src/b.js": "export const sum = (a, b) => a + b\n" })
  const r = spawnSync(process.execPath, [script("security-auditor/scripts/sink-scan.mjs")], { cwd: clean.dir, encoding: "utf-8" })
  assert.equal(r.status, 0)
  assert.match(r.stdout, /no candidate sinks/)
})

test("detect: stack with versions, package manager, checks, env names, layout and CI", async () => {
  const dir = project({
    "package.json": { name: "shop", engines: { node: ">=22" }, scripts: { test: "vitest", lint: "eslint .", dev: "next dev" }, dependencies: { next: "15.1.0", react: "19.0.0", "@prisma/client": "6" }, devDependencies: { tailwindcss: "^4", vitest: "^3", typescript: "^5" } },
    "pnpm-lock.yaml": "",
    ".env.example": "DATABASE_URL=postgres://\n# comment\nexport NEXT_PUBLIC_KEY=x\n",
    ".github/workflows/ci.yml": "",
    "Dockerfile": "",
    "src/app/page.tsx": "",
    "node_modules/x/index.js": "",
  })
  const d = await detect(dir)
  assert.equal(d.name, "shop")
  assert.deepEqual(d.languages, ["TypeScript"])
  assert.equal(d.runtime, "node >=22")
  assert.equal(d.packageManager, "pnpm")
  assert.deepEqual(d.stack.framework, ["next 15.1.0", "react 19.0.0"])
  assert.deepEqual(d.stack.styling, ["tailwindcss ^4"])
  assert.deepEqual(d.stack.data, ["@prisma/client 6"])
  assert.deepEqual(d.checks.commands, ["lint: pnpm run lint", "test: pnpm run test"])
  assert.deepEqual(d.env, ["DATABASE_URL", "NEXT_PUBLIC_KEY"])
  assert.deepEqual(d.directories, ["src"])
  assert.deepEqual(d.ci, [".github/workflows/ci.yml"])
  assert.deepEqual(d.deploy, ["Dockerfile"])
  assert.equal(d.agentsMd, "missing")
  const go = await detect(project({ "go.mod": "module x" }))
  assert.deepEqual([go.languages, go.packageManager], [["Go"], null])
})

test("criteria: the branch's change and its acceptance criteria, not other checkboxes", () => {
  const proposal = "# CSV export\n## Acceptance criteria\n- [ ] Redirects to /home\n- [x] Keeps the query string\n- Item\n  **Acceptance criteria:**\n  - [ ] 302 on success\n## Out of scope\n- [ ] not a criterion\n"
  assert.deepEqual(extractCriteria(proposal).map((c) => c.text), ["Redirects to /home", "Keeps the query string", "302 on success"])
  const dir = project({ "docs/changes/login-redirect/proposal.md": proposal, "docs/changes/other/proposal.md": "" })
  assert.equal(findChange(dir, "fix/login-redirect"), "login-redirect")
  assert.equal(findChange(dir, "feat/42-login-redirect"), "login-redirect")
})

test("criteria CLI: numbered criteria, task progress and changed files; exit 1 without a change", () => {
  const { dir, git } = gitRepo({})
  git("switch", "-qc", "fix/login-redirect")
  assert.equal(spawnSync(process.execPath, [script("verify-task/scripts/criteria.mjs")], { cwd: dir }).status, 1)
  fs.mkdirSync(path.join(dir, "docs/changes/login-redirect"), { recursive: true })
  fs.writeFileSync(path.join(dir, "docs/changes/login-redirect/proposal.md"), "## Acceptance criteria\n- [ ] Redirects to /home\n")
  fs.writeFileSync(path.join(dir, "docs/changes/login-redirect/tasks.md"), "- [x] 1.1 Redirect\n- [ ] 1.2 Test\n")
  const r = spawnSync(process.execPath, [script("verify-task/scripts/criteria.mjs")], { cwd: dir, encoding: "utf-8" })
  assert.equal(r.status, 0)
  assert.equal(r.stdout, "change: docs/changes/login-redirect\n1. Redirects to /home\ntasks: 1/2 done, open: docs/changes/login-redirect/tasks.md:2\nchanged files (2): docs/changes/login-redirect/proposal.md, docs/changes/login-redirect/tasks.md\n")
})

test("inventory: native elements outside the UI dir that a design-system component replaces", () => {
  const dir = project({
    "components/ui/button/button.tsx": "export const Button = () => <button />",
    "components/ui-legacy/x.tsx": "<button>",
    "app/page.tsx": "<div>\n  <button onClick={go}>Go</button>\n  <select></select>\n  <Button />\n</div>",
  })
  assert.deepEqual(inventory(dir).rawElements, [
    { file: "app/page.tsx:2", tag: "button", component: "components/ui/button/" },
    { file: "components/ui-legacy/x.tsx:1", tag: "button", component: "components/ui/button/" },
  ])
})
