import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath, pathToFileURL } from "node:url"

import {
  configureMcp, createCodexMarketplace, INSTALLERS, installOpencodePlugins, installSkills, parseArgs, parseTargets,
  removeAntigravityLeftovers, removeLegacyAgents, renderSkill, REPO_ROOT, splitFrontmatter, UsageError,
} from "../scripts/install.mjs"
import { PROVIDER_NAMES, PROVIDERS } from "../scripts/providers.mjs"

const INSTALL = fileURLToPath(new URL("../scripts/install.mjs", import.meta.url))
const SKILLS = fs.readdirSync(path.join(REPO_ROOT, "skills"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
const scratch = []
const tmp = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-toolbox-install-"))
  scratch.push(dir)
  return dir
}
test.after(() => scratch.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })))
const frontmatterKeys = (text) => splitFrontmatter(text).frontmatter.split("\n").filter((l) => /^[\w-]+:/.test(l)).map((l) => l.split(":")[0])

test("targets: all expands, duplicates collapse, unknown targets are usage errors", () => {
  assert.deepEqual(parseTargets("all"), PROVIDER_NAMES)
  assert.deepEqual(parseTargets("Codex, claude,codex"), ["codex", "claude"])
  assert.throws(() => parseTargets("claude,antigravity"), UsageError)
  assert.throws(() => parseArgs(["--targets"]), UsageError)
  assert.throws(() => parseArgs(["--bogus"]), UsageError)
  assert.equal(parseArgs(["--project", "x"]).project, path.resolve("x"))
})

test("installSkills removes the toolbox's copy of a dropped skill, never a user's skill of that name", () => {
  const ours = tmp()
  const theirs = tmp()
  fs.mkdirSync(path.join(ours, "code-review"))
  fs.writeFileSync(path.join(ours, "code-review", "SKILL.md"), "---\nname: code-review\n---\nLint, types and tests are `verify-task`'s job, so don't rerun them here.\n")
  fs.mkdirSync(path.join(theirs, "code-review"))
  fs.writeFileSync(path.join(theirs, "code-review", "SKILL.md"), "---\nname: code-review\n---\nMy team's review.\n")
  installSkills(REPO_ROOT, ours, "codex")
  installSkills(REPO_ROOT, theirs, "codex")
  assert.ok(!fs.existsSync(path.join(ours, "code-review")))
  assert.ok(fs.existsSync(path.join(theirs, "code-review", "SKILL.md")))
})

test("renderSkill keeps the file for Claude and only the provider's keys elsewhere", () => {
  const text = "---\nname: demo\ndescription: >\n  Folded\n  text\nallowed-tools: Read Bash\n---\n\n# body\n"
  assert.equal(renderSkill(text, null), text)
  assert.equal(renderSkill(text, ["name", "description"]), "---\nname: demo\ndescription: Folded text\n---\n\n# body\n")
  assert.throws(() => renderSkill("---\nname: x\n---\n", ["name", "description"], "x"), /no description/)
})

for (const provider of PROVIDER_NAMES) {
  test(`installSkills for ${provider}: every skill, its resources, and the provider's front matter`, () => {
    const target = tmp()
    fs.mkdirSync(path.join(target, SKILLS[0], "stale"), { recursive: true })
    assert.deepEqual(installSkills(REPO_ROOT, target, provider), SKILLS)
    assert.ok(!fs.existsSync(path.join(target, SKILLS[0], "stale")), "earlier copies are replaced, not merged")
    for (const name of SKILLS) {
      const installed = fs.readFileSync(path.join(target, name, "SKILL.md"), "utf-8")
      const fields = PROVIDERS[provider].skillFields
      if (fields) assert.deepEqual(frontmatterKeys(installed), fields, `${provider}/${name} front matter`)
      else assert.equal(installed, fs.readFileSync(path.join(REPO_ROOT, "skills", name, "SKILL.md"), "utf-8"))
      for (const sub of ["scripts", "references"]) {
        const source = path.join(REPO_ROOT, "skills", name, sub)
        if (fs.existsSync(source)) assert.deepEqual(fs.readdirSync(path.join(target, name, sub)).sort(), fs.readdirSync(source).sort())
      }
    }
  })
}

test("legacy sub-agents from earlier versions are removed, other files kept", () => {
  const root = tmp()
  fs.mkdirSync(path.join(root, "agents"), { recursive: true })
  fs.writeFileSync(path.join(root, "agents", "plan-expert-agent.md"), "")
  fs.writeFileSync(path.join(root, "agents", "mine.md"), "")
  assert.deepEqual(removeLegacyAgents(root, "opencode"), ["plan-expert-agent"])
  assert.deepEqual(fs.readdirSync(path.join(root, "agents")), ["mine.md"])
})

test("OpenCode plugins point at the checkout and the copied guard blocks git push", async () => {
  const target = tmp()
  const names = installOpencodePlugins(REPO_ROOT, target)
  assert.deepEqual(names, ["analytics-core.mjs", "analytics-plugin.mjs", "guard-plugin.mjs", "orchestrate-plugin.mjs"])
  for (const name of names) assert.doesNotMatch(fs.readFileSync(path.join(target, name), "utf-8"), /__AI_TOOLBOX_REPO_ROOT__/)
  const { AiToolboxGuardPlugin } = await import(pathToFileURL(path.join(target, "guard-plugin.mjs")).href)
  const hooks = await AiToolboxGuardPlugin({ directory: target })
  await assert.rejects(hooks["tool.execute.before"]({ tool: "bash" }, { args: { command: "git push" } }), /ai-toolbox guard/)
  await hooks["tool.execute.before"]({ tool: "bash" }, { args: { command: "git status" } })

  const { AiToolboxOrchestratePlugin } = await import(pathToFileURL(path.join(target, "orchestrate-plugin.mjs")).href)
  const { SESSION_CONTEXT } = await import("../hooks/session-start.mjs")
  const output = { system: ["base"] }
  await (await AiToolboxOrchestratePlugin())["experimental.chat.system.transform"]({}, output)
  assert.deepEqual(output.system, ["base", SESSION_CONTEXT])
})

test("Antigravity leftovers: only what earlier versions installed is removed", () => {
  const project = tmp()
  const home = tmp()
  const knowledge = path.join(project, ".gemini", "antigravity", "knowledge")
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(project, rel)), { recursive: true })
    fs.writeFileSync(path.join(project, rel), text)
  }
  write(".gemini/antigravity/knowledge/skill_plan-expert/metadata.json", '{"summary": "Use this knowledge item when the user types `/plan-expert`"}')
  write(".gemini/antigravity/knowledge/skill_retired-skill/metadata.json", '{"summary": "Use this knowledge item when the user types `/retired-skill`"}')
  write(".gemini/antigravity/knowledge/agent_orchestrator/metadata.json", "{}")
  write(".gemini/antigravity/knowledge/skill_mine/metadata.json", '{"summary": "my own notes"}')
  write(".agents/workflows/plan-expert.md", "Read the file at: `.gemini/antigravity/knowledge/skill_plan-expert/artifacts/SKILL.md`")
  write(".agents/workflows/mine.md", "my own workflow")
  const mcp = path.join(home, ".gemini", "antigravity", "mcp_config.json")
  fs.mkdirSync(path.dirname(mcp), { recursive: true })
  fs.writeFileSync(mcp, JSON.stringify({ mcpServers: { ai__toolbox: { command: "pnpm" }, other: { command: "x" } } }))

  assert.equal(removeAntigravityLeftovers(project, home).length, 5)
  assert.deepEqual(fs.readdirSync(knowledge), ["skill_mine"])
  assert.deepEqual(fs.readdirSync(path.join(project, ".agents", "workflows")), ["mine.md"])
  assert.deepEqual(JSON.parse(fs.readFileSync(mcp, "utf-8")), { mcpServers: { other: { command: "x" } } })
  assert.deepEqual(removeAntigravityLeftovers(project, home), [], "idempotent")

  fs.rmSync(path.join(knowledge, "skill_mine"), { recursive: true })
  fs.rmSync(path.join(project, ".agents", "workflows", "mine.md"))
  removeAntigravityLeftovers(project, home)
  assert.ok(!fs.existsSync(path.join(project, ".gemini")), "empty .gemini dirs are pruned")
  assert.ok(!fs.existsSync(path.join(project, ".agents", "workflows")))

  fs.writeFileSync(mcp, "{broken")
  assert.deepEqual(removeAntigravityLeftovers(project, home), [])
  assert.equal(fs.readFileSync(mcp, "utf-8"), "{broken", "a malformed config is left alone")
})

test("MCP config: JSON clients keep their other settings", () => {
  const dir = tmp()
  const claude = path.join(dir, "claude.json")
  fs.writeFileSync(claude, JSON.stringify({ theme: "dark", mcpServers: { other: { command: "x" } } }))
  configureMcp("claude", claude, REPO_ROOT)
  const written = JSON.parse(fs.readFileSync(claude, "utf-8"))
  assert.equal(written.theme, "dark")
  assert.deepEqual(written.mcpServers.other, { command: "x" })
  assert.deepEqual(written.mcpServers.ai__toolbox.args, ["--dir", path.join(REPO_ROOT, "tools", "learn-tool"), "--silent", "run", "mcp:start"])

  const opencode = path.join(dir, "nested", "opencode.json")
  fs.mkdirSync(path.dirname(opencode))
  fs.writeFileSync(opencode, JSON.stringify({ default_agent: "orchestrator-agent", model: "m" }))
  configureMcp("opencode", opencode, REPO_ROOT)
  const oc = JSON.parse(fs.readFileSync(opencode, "utf-8"))
  assert.equal(oc.default_agent, undefined)
  assert.equal(oc.model, "m")
  assert.deepEqual(oc.mcp.ai__toolbox.command.slice(0, 3), ["pnpm", "--dir", path.join(REPO_ROOT, "tools", "learn-tool")])

  fs.writeFileSync(claude, "[1]")
  assert.throws(() => configureMcp("claude", claude, REPO_ROOT), /JSON object/)
})

test("MCP config: Codex TOML block is idempotent and leaves the rest of the file alone", () => {
  const file = path.join(tmp(), "config.toml")
  fs.writeFileSync(file, 'model = "o3"\n')
  configureMcp("codex", file, REPO_ROOT)
  const once = fs.readFileSync(file, "utf-8")
  configureMcp("codex", file, REPO_ROOT)
  assert.equal(fs.readFileSync(file, "utf-8"), once)
  assert.match(once, /^model = "o3"\n\n# BEGIN AI TOOLBOX MCPS\n\[mcp_servers\.ai__toolbox\]\ncommand = "pnpm"\nargs = \[/)
  assert.equal(once.match(/BEGIN AI TOOLBOX MCPS/g).length, 1)
})

test("Codex marketplace: manifest, plugin manifest and rendered skills", () => {
  const root = createCodexMarketplace(REPO_ROOT, tmp())
  const manifest = JSON.parse(fs.readFileSync(path.join(root, ".agents", "plugins", "marketplace.json"), "utf-8"))
  assert.equal(manifest.plugins[0].source.path, "./plugins/ai-toolbox")
  const plugin = path.join(root, "plugins", "ai-toolbox")
  assert.ok(fs.existsSync(path.join(plugin, ".codex-plugin", "plugin.json")))
  assert.ok(fs.existsSync(path.join(plugin, "hooks", "codex-hooks.json")))
  assert.deepEqual(fs.readdirSync(path.join(plugin, "skills")).sort(), SKILLS)
})

test("Claude install falls back to update/enable and fails loudly when the CLI is missing", () => {
  const calls = []
  const ok = (cmd, args) => (calls.push(args.slice(0, 2).join(" ")), { ok: !(args.includes("add") || args[1] === "install") })
  INSTALLERS.claude({}, { run: ok, log: () => {} })
  assert.deepEqual(calls, ["plugins marketplace", "plugins marketplace", "plugins install", "plugins enable"])
  assert.throws(() => INSTALLERS.claude({}, { run: () => ({ ok: false, output: "" }), log: () => {} }), /claude plugin install failed/)
})

test("CLI: per-project Codex and OpenCode install into a temp project, then exit 0", () => {
  const home = tmp()
  const project = tmp()
  const result = spawnSync("node", [INSTALL, "--targets", "codex,opencode", "--skip-mcp", "--project", project], { encoding: "utf-8", env: { ...process.env, HOME: home }, stdio: "pipe" })
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(fs.readdirSync(path.join(project, ".agents", "skills")).sort(), SKILLS)
  assert.deepEqual(fs.readdirSync(path.join(project, ".opencode", "skills")).sort(), SKILLS)
  assert.ok(fs.existsSync(path.join(project, ".opencode", "plugins", "guard-plugin.mjs")))
  assert.deepEqual(fs.readdirSync(home), [], "per-project installs with --skip-mcp touch nothing in HOME")
})

test("CLI: unknown targets and missing targets exit 2 without installing", () => {
  const project = tmp()
  for (const args of [["--targets", "antigravity"], []]) {
    const result = spawnSync("node", [INSTALL, ...args, "--skip-mcp", "--project", project], { encoding: "utf-8", stdio: "pipe" })
    assert.equal(result.status, 2, args.join(" "))
    assert.match(result.stderr, /Usage:/)
  }
  assert.deepEqual(fs.readdirSync(project), [])
})
