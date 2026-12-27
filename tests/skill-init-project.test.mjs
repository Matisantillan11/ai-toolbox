// init-project: workspace-aware detection, the docs plan, and the docs check.
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { detect, kindOf, pnpmGlobs } from "../skills/init-project/scripts/detect.mjs"
import { blank, plan } from "../skills/init-project/scripts/docs-plan.mjs"
import { fromLockfile, resolveVersions } from "../skills/nodejs-best-practices/scripts/versions.mjs"
import { checkDoc, checkProject, stackDrift } from "../skills/init-project/scripts/docs-check.mjs"
import { REQUIRED } from "../skills/init-project/scripts/docs-plan.mjs"

const script = (rel) => fileURLToPath(new URL(`../skills/${rel}`, import.meta.url))
const dirs = []
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))
function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "init-"))
  dirs.push(dir)
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), typeof content === "string" ? content : JSON.stringify(content))
  }
  return dir
}

const MONOREPO = {
  "package.json": { name: "acme", private: true },
  "pnpm-workspace.yaml": "packages:\n  - apps/*\n  - \"packages/*\" # shared\nonlyBuiltDependencies:\n  - esbuild\n",
  "apps/web/package.json": { name: "@acme/web", dependencies: { next: "16.4.6", react: "19.2.8" } },
  "apps/api/package.json": { name: "@acme/api", dependencies: { hono: "^4.13.14", "drizzle-orm": "^0.45.4", postgres: "^3.4.9" } },
  "apps/node_modules/.keep": "",
  "packages/contracts/package.json": { name: "@acme/contracts", dependencies: { zod: "^4" } },
  "apps/web/AGENTS.md": "# web\n",
}

test("detect: kinds, the packages: list only, and one entry per workspace package", async () => {
  assert.deepEqual(pnpmGlobs(MONOREPO["pnpm-workspace.yaml"]), ["apps/*", "packages/*"])
  assert.equal(kindOf({ next: "16" }), "frontend")
  assert.equal(kindOf({ hono: "4" }), "backend")
  assert.equal(kindOf({ pg: "8" }), "backend")
  assert.equal(kindOf({ zod: "4" }), "library")
  const d = await detect(project(MONOREPO))
  assert.deepEqual(d.packages.map((p) => [p.path, p.name, p.kind]), [
    ["apps/api", "@acme/api", "backend"],
    ["apps/web", "@acme/web", "frontend"],
    ["packages/contracts", "@acme/contracts", "library"],
  ])
  assert.deepEqual(d.packages[1].stack.framework, ["next 16.4.6", "react 19.2.8"])
})

test("plan: a monorepo keeps AGENTS and CLAUDE at the root and every doc by kind in each package", async () => {
  const root = project(MONOREPO)
  const files = plan(root, await detect(root)).map((e) => [e.file, e.owner, e.variant, e.status])
  assert.deepEqual(files, [
    ["AGENTS.md", "init-project", "monorepo", "create"],
    ["CLAUDE.md", "init-project", null, "create"],
    ["apps/api/AGENTS.md", "init-project", "app", "create"],
    ["apps/api/CLAUDE.md", "init-project", null, "create"],
    ["apps/api/FOUNDATIONS.md", "nodejs-best-practices", "nodejs", "create"],
    ["apps/api/SECURITY.md", "init-project", "api", "create"],
    ["apps/web/AGENTS.md", "init-project", "app", "update"],
    ["apps/web/CLAUDE.md", "init-project", null, "create"],
    ["apps/web/FOUNDATIONS.md", "nextjs-best-practices", "nextjs", "create"],
    ["apps/web/DESIGN.md", "design-expert", null, "create"],
    ["apps/web/SEO.md", "init-project", null, "create"],
    ["apps/web/ACCESSIBILITY.md", "init-project", null, "create"],
    ["apps/web/SECURITY.md", "init-project", "web", "create"],
    ["packages/contracts/AGENTS.md", "init-project", "app", "create"],
    ["packages/contracts/CLAUDE.md", "init-project", null, "create"],
  ])
  // Every template the plan points to exists, so the skill can open it without listing file names.
  const withTemplates = plan(root, await detect(root)).filter((e) => e.template)
  assert.deepEqual(withTemplates.map((e) => path.basename(e.template)), ["AGENTS.monorepo.md", "AGENTS.app.md", "SECURITY.api.md", "AGENTS.app.md", "SEO.md", "ACCESSIBILITY.md", "SECURITY.web.md", "AGENTS.app.md"])
  for (const e of withTemplates) assert.ok(fs.existsSync(e.template), e.template)
})

test("plan: a single app gets every doc at the root; a blank project plans from the chosen kind", async () => {
  const root = project({ "package.json": { name: "api", dependencies: { hono: "4" } } })
  assert.deepEqual(plan(root, await detect(root)).map((e) => e.file), ["AGENTS.md", "CLAUDE.md", "FOUNDATIONS.md", "SECURITY.md"])
  const empty = project({})
  assert.deepEqual(plan(empty, blank(empty, "frontend")).map((e) => `${e.file}:${e.owner}`), [
    "AGENTS.md:init-project", "CLAUDE.md:init-project", "FOUNDATIONS.md:nextjs-best-practices", "DESIGN.md:design-expert",
    "SEO.md:init-project", "ACCESSIBILITY.md:init-project", "SECURITY.md:init-project",
  ])
  const r = spawnSync(process.execPath, [script("init-project/scripts/docs-plan.mjs"), "--cwd", empty], { encoding: "utf-8" })
  assert.equal(r.status, 2)
  assert.match(r.stderr, /blank project needs --kind frontend\|backend/)
})

const fakeFetch = (routes) => async (url) => {
  if (!(url in routes)) throw new Error("offline")
  return { ok: true, json: async () => routes[url] }
}

test("versions: lockfile formats for pnpm, npm and yarn", () => {
  const pnpm = "lockfileVersion: '9.0'\npackages:\n  '@trpc/server@11.29.7':\n    resolution: {}\n  next@16.4.6:\n    resolution: {}\n"
  assert.equal(fromLockfile(pnpm, "pnpm", "next"), "16.4.6")
  assert.equal(fromLockfile(pnpm, "pnpm", "@trpc/server"), "11.29.7")
  assert.equal(fromLockfile(JSON.stringify({ packages: { "node_modules/hono": { version: "4.13.20" } } }), "npm", "hono"), "4.13.20")
  assert.equal(fromLockfile('"hono@^4.0.0":\n  version "4.13.20"\n', "yarn", "hono"), "4.13.20")
  assert.equal(fromLockfile(pnpm, "pnpm", "react"), null)
})

test("versions: installed → lockfile → range → latest → unknown, and Node pin → LTS → unknown", async () => {
  const root = project({
    "package.json": { dependencies: { hono: "^4.1.0", zod: "catalog:", next: "^16.0.0" }, devDependencies: { typescript: "~5.9.0" } },
    "node_modules/hono/package.json": { version: "4.13.20" },
    "pnpm-lock.yaml": "packages:\n  next@16.4.6:\n    resolution: {}\n",
  })
  const fetch = fakeFetch({ "https://registry.npmjs.org/drizzle-orm/latest": { version: "0.45.4" }, "https://nodejs.org/dist/index.json": [{ version: "v27.0.0", lts: false }, { version: "v26.15.1", lts: "Hydrogen" }] })
  const list = await resolveVersions(root, ["hono", "next", "typescript", "drizzle-orm", "left-pad"], { node: true, fetch })
  assert.deepEqual(list.map((v) => [v.name, v.version, v.major, v.source]), [
    ["node", "26.15.1", 26, "lts"],
    ["hono", "4.13.20", 4, "installed"],
    ["next", "16.4.6", 16, "lockfile"],
    ["typescript", "5.9.0", 5, "range"],
    ["drizzle-orm", "0.45.4", 0, "latest"],
    ["left-pad", null, null, "unknown"],
  ])
  const pinned = project({ "package.json": { engines: { node: ">=24" } } })
  assert.deepEqual((await resolveVersions(pinned, [], { node: true, fetch: fakeFetch({}) }))[0], { name: "node", version: "24", major: 24, source: "range" })
  assert.equal((await resolveVersions(project({}), [], { node: true, fetch: fakeFetch({}) }))[0].source, "unknown")
})

test("versions CLI: exit 0 when resolved from the project, 2 on usage errors", () => {
  const root = project({ "node_modules/hono/package.json": { version: "4.13.20" } })
  const run = (...a) => spawnSync(process.execPath, [script("nodejs-best-practices/scripts/versions.mjs"), ...a], { encoding: "utf-8" })
  const r = run("--cwd", root, "--packages", "hono", "--json")
  assert.equal(r.status, 0)
  assert.deepEqual(JSON.parse(r.stdout), [{ name: "hono", version: "4.13.20", major: 4, source: "installed" }])
  assert.equal(run("--cwd", root).status, 2)
})

const TEMPLATES = [
  ["init-project/references/templates/AGENTS.app.md", "AGENTS.md", null],
  ["init-project/references/templates/AGENTS.monorepo.md", "AGENTS.md", "monorepo"],
  ["init-project/references/templates/SEO.md", "SEO.md", null],
  ["init-project/references/templates/ACCESSIBILITY.md", "ACCESSIBILITY.md", null],
  ["init-project/references/templates/SECURITY.web.md", "SECURITY.md", null],
  ["init-project/references/templates/SECURITY.api.md", "SECURITY.md", null],
  ["nodejs-best-practices/references/foundations-template.md", "FOUNDATIONS.md", null],
  ["nextjs-best-practices/references/foundations-template.md", "FOUNDATIONS.md", null],
]

test("templates: each carries its doc's required sections, and docs-check flags its placeholders", () => {
  for (const [rel, doc, variant] of TEMPLATES) {
    const file = script(rel)
    const gaps = checkDoc(path.dirname(file), file, doc, variant)
    assert.deepEqual(gaps.filter((g) => !/unfilled placeholder|links to missing|doesn't route/.test(g)), [], rel)
    assert.ok(gaps.some((g) => /unfilled placeholder/.test(g)), `${rel}: placeholders must be caught`)
  }
})

const APP_AGENTS = (docs, stack = []) => `# Web — agent guide\n\n## Stack\n| Area | Package | Version |\n|---|---|---|\n${stack.map(([n, v]) => `| x | \`${n}\` | ${v} |`).join("\n")}\n## Commands\n| Dev | \`pnpm dev\` |\n## Project documentation\n${docs.map((d) => `- [\`${d}\`](./${d})`).join("\n")}\n## Non-negotiables\n1. Reuse.\n## Definition of done\n- [ ] pnpm test\n`
const SECTIONS = (doc) => REQUIRED[doc].map((h) => `## ${h.split("|")[0]}\nx\n`).join("")

test("docs-check: a complete monorepo passes; each kind of gap is named", () => {
  const root = project({
    ...MONOREPO,
    "AGENTS.md": "# Acme monorepo\n## Packages\napps/api/AGENTS.md apps/web/AGENTS.md packages/contracts/AGENTS.md\n## Workspace rules\n- pnpm\n## Project documentation\nx\n",
    "CLAUDE.md": "@AGENTS.md\n",
    "apps/api/AGENTS.md": APP_AGENTS(["FOUNDATIONS.md", "SECURITY.md"], [["node", "24.0.0"], ["hono", "4.13.14"], ["drizzle-orm", "0.45.4"], ["postgres", "3.4.9"]]),
    "apps/api/CLAUDE.md": "@AGENTS.md\n",
    "apps/api/FOUNDATIONS.md": SECTIONS("FOUNDATIONS.md"),
    "apps/api/SECURITY.md": SECTIONS("SECURITY.md"),
    "apps/web/AGENTS.md": APP_AGENTS(["FOUNDATIONS.md", "DESIGN.md", "SEO.md", "ACCESSIBILITY.md", "SECURITY.md"], [["next", "16.4.6"], ["react", "19.2.8"]]),
    "apps/web/CLAUDE.md": "@AGENTS.md\n",
    "apps/web/FOUNDATIONS.md": SECTIONS("FOUNDATIONS.md"),
    "apps/web/DESIGN.md": "# Design\n",
    "apps/web/SEO.md": SECTIONS("SEO.md"),
    "apps/web/ACCESSIBILITY.md": SECTIONS("ACCESSIBILITY.md"),
    "apps/web/SECURITY.md": SECTIONS("SECURITY.md"),
    "packages/contracts/AGENTS.md": APP_AGENTS([]),
    "packages/contracts/CLAUDE.md": "@AGENTS.md\n",
  })
  // DESIGN.md validity belongs to design-expert's validator; everything else must pass here.
  const entries = async () => plan(root, await detect(root))
  return entries().then((e) => {
    assert.deepEqual(checkProject(root, e).filter((g) => !g.includes("DESIGN.md")), [])
    fs.writeFileSync(path.join(root, "apps/api/CLAUDE.md"), "see AGENTS.md\n")
    fs.writeFileSync(path.join(root, "apps/api/SECURITY.md"), "## Rules\nUse {{the auth library}}.\n")
    fs.writeFileSync(path.join(root, "apps/api/AGENTS.md"), APP_AGENTS(["FOUNDATIONS.md", "GUIDE.md"], [["hono", "4.13.14"], ["drizzle-orm", "0.45.4"], ["postgres", "3.4.9"]]).replace("## Commands", "## Scripts"))
    fs.rmSync(path.join(root, "packages/contracts/AGENTS.md"))
    assert.deepEqual(checkProject(root, e).filter((g) => !g.includes("DESIGN.md")), [
      "apps/api/AGENTS.md: links to missing ./GUIDE.md",
      "apps/api/AGENTS.md: doesn't route to SECURITY.md",
      "apps/api/CLAUDE.md: doesn't import @AGENTS.md",
      "apps/api/SECURITY.md: missing section Stop and ask",
      "apps/api/SECURITY.md: missing section Verify before done",
      "apps/api/SECURITY.md:2: unfilled placeholder {{the auth library}}",
      "packages/contracts/AGENTS.md: missing",
    ])
  })
})

test("docs-check CLI: exit 1 with gaps, 2 on usage errors", () => {
  const root = project({ "package.json": { name: "api", dependencies: { hono: "4" } } })
  const run = (...a) => spawnSync(process.execPath, [script("init-project/scripts/docs-check.mjs"), ...a], { encoding: "utf-8" })
  const r = run("--cwd", root)
  assert.equal(r.status, 1)
  assert.match(r.stdout, /^docs have gaps:\n- AGENTS.md: missing\n/)
  assert.equal(run("--cwd", project({})).status, 2)
  assert.equal(run("--file", path.join(root, "x.md"), "--doc", "README.md").status, 2)
})

test("stackDrift: drifted versions, missing core packages and stale rows; ranges compare majors only", () => {
  const dir = project({
    "package.json": { dependencies: { next: "16.4.6", react: "^19.0.0", tailwindcss: "^4", zod: "^4" }, devDependencies: { vitest: "^5" } },
    "node_modules/next/package.json": { version: "16.5.3" },
  })
  const md = (rows) => `# Web\n## Stack\n| Area | Package | Version |\n|---|---|---|\n${rows.map(([n, v]) => `| x | \`${n}\` | ${v} |`).join("\n")}\n## Commands\n`
  assert.deepEqual(stackDrift(dir, md([["node", "24.1.0"], ["next", "16.4.6"], ["react", "19.2.8"], ["vitest", "5.0.5"], ["express", "5.0.0"]]), "AGENTS.md"), [
    "AGENTS.md: Stack says next 16.4.6, the project has 16.5.3 (installed)",
    "AGENTS.md: Stack lists express, which is no longer a dependency",
    "AGENTS.md: Stack is missing tailwindcss",
  ])
  assert.deepEqual(stackDrift(dir, md([["next", "16.5.3"], ["react", "18.3.1"], ["tailwindcss", "4.1.0"]]), "AGENTS.md"), ["AGENTS.md: Stack says react 18.3.1, the project has 19.0.0 (range)"])
  assert.deepEqual(stackDrift(dir, "# Web\n## Commands\n", "AGENTS.md"), [], "no table: only the missing-section gap reports it")
})
