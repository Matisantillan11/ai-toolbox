#!/usr/bin/env node
// Installs the toolbox into Claude Code, Codex and OpenCode from this checkout.
// install.sh only bootstraps (clone or update the checkout, check node/pnpm) and then runs this file.
// Every step is an exported function so tests can run it against a temporary HOME and project.
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import readline from "node:readline/promises"
import { fileURLToPath } from "node:url"
import { LEGACY_AGENTS, PROVIDER_NAMES, PROVIDERS, REMOVED_SKILLS, toolboxHome } from "./providers.mjs"

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const CLAUDE_MARKETPLACE_SOURCE = "https://github.com/Matisantillan11/ai-toolbox"
const MARKETPLACE_NAME = "ai-toolbox"
const PLUGIN_REF = "ai-toolbox@ai-toolbox"
const REPO_ROOT_PLACEHOLDER = "__AI_TOOLBOX_REPO_ROOT__"
const CODEX_MCP_START = "# BEGIN AI TOOLBOX MCPS"
const CODEX_MCP_END = "# END AI TOOLBOX MCPS"

const HELP = `Usage: node scripts/install.mjs [options]

Options:
  --targets <list>    Comma-separated: ${PROVIDER_NAMES.join(",")},all (prompted when omitted)
  --global-opencode   Install OpenCode assets into ~/.config/opencode instead of ./.opencode
  --codex-plugin      Install Codex as a native plugin (default: skills in ./.agents/skills)
  --force-clean       Remove existing AI Toolbox assets for the targets before installing
  --project <dir>     Project for per-project installs (default: current directory)
  --skip-mcp          Skip tool dependencies, databases and MCP client config
  --help              Show this help
`

export class UsageError extends Error {}

/** @param {string[]} argv */
export function parseArgs(argv) {
  const opts = { targets: [], globalOpencode: false, codexPlugin: false, forceClean: false, skipMcp: false, project: process.cwd(), help: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--targets" || arg === "--project") {
      const value = argv[++i]
      if (!value) throw new UsageError(`${arg} requires a value`)
      if (arg === "--project") opts.project = path.resolve(value)
      else opts.targets = parseTargets(value)
    } else if (arg === "--global-opencode") opts.globalOpencode = true
    else if (arg === "--codex-plugin") opts.codexPlugin = true
    else if (arg === "--force-clean") opts.forceClean = true
    else if (arg === "--skip-mcp") opts.skipMcp = true
    else if (arg === "--help" || arg === "-h") opts.help = true
    else throw new UsageError(`unknown option '${arg}'`)
  }
  return opts
}

/** @param {string} raw */
export function parseTargets(raw) {
  const targets = []
  for (const item of raw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)) {
    if (item === "all") return [...PROVIDER_NAMES]
    if (!PROVIDER_NAMES.includes(item)) throw new UsageError(`unknown target '${item}'; use ${PROVIDER_NAMES.join(", ")} or all`)
    if (!targets.includes(item)) targets.push(item)
  }
  return targets
}

/** Splits `---\n<frontmatter>\n---\n<body>`; text without front matter has an empty one. */
export function splitFrontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n?/)
  return match ? { frontmatter: match[1], body: text.slice(match[0].length) } : { frontmatter: "", body: text }
}

/** Reads one top-level key, joining `>`/`|` block scalars into a single line. */
export function frontmatterValue(frontmatter, key) {
  const lines = frontmatter.split("\n")
  const at = lines.findIndex((line) => line.startsWith(`${key}:`))
  if (at === -1) return null
  const value = lines[at].slice(key.length + 1).trim()
  if (value !== ">" && value !== "|") return value || null
  const parts = []
  for (const line of lines.slice(at + 1)) {
    if (!line.startsWith("  ")) break
    parts.push(line.trim())
  }
  return parts.filter(Boolean).join(" ") || null
}

/**
 * Renders a SKILL.md for one agent: `fields` null keeps the file as written,
 * otherwise only those front matter keys are kept, in that order.
 */
export function renderSkill(text, fields, name = "skill") {
  if (!fields) return text
  const { frontmatter, body } = splitFrontmatter(text)
  const values = Object.fromEntries(fields.map((key) => [key, frontmatterValue(frontmatter, key)]))
  values.name ??= name
  if (!values.description) throw new Error(`skill ${name} has no description`)
  return ["---", ...fields.filter((key) => values[key]).map((key) => `${key}: ${values[key]}`), "---", ""].join("\n") + body
}

/** Copies every skill into `targetDir`, replacing earlier copies, rendered for `provider`. */
export function installSkills(repo, targetDir, provider) {
  const { skillFields } = PROVIDERS[provider]
  const names = fs.readdirSync(path.join(repo, "skills"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
  fs.mkdirSync(targetDir, { recursive: true })
  for (const name of names) {
    const dest = path.join(targetDir, name)
    fs.rmSync(dest, { recursive: true, force: true })
    fs.cpSync(path.join(repo, "skills", name), dest, { recursive: true })
    const file = path.join(dest, "SKILL.md")
    fs.writeFileSync(file, renderSkill(fs.readFileSync(file, "utf-8"), skillFields, name))
  }
  for (const [name, marker] of Object.entries(REMOVED_SKILLS)) {
    const file = path.join(targetDir, name, "SKILL.md")
    if (fs.existsSync(file) && fs.readFileSync(file, "utf-8").includes(marker)) fs.rmSync(path.join(targetDir, name), { recursive: true, force: true })
  }
  return names
}

export function removeLegacyAgents(root, provider) {
  const { legacyAgents } = PROVIDERS[provider]
  if (!legacyAgents) return []
  const removed = []
  for (const name of LEGACY_AGENTS) {
    const file = path.join(root, legacyAgents.dir, `${name}${legacyAgents.ext}`)
    if (fs.existsSync(file)) {
      fs.rmSync(file)
      removed.push(name)
    }
  }
  return removed
}

// What the old Antigravity installer wrote, so only its own files match (also for skills removed since).
const ANTIGRAVITY_WORKFLOW = /\.gemini\/antigravity\/knowledge\/skill_[\w-]+\/artifacts\/SKILL\.md/
const ANTIGRAVITY_KNOWLEDGE = "Use this knowledge item when the user types"

const removeDirIfEmpty = (dir) => fs.existsSync(dir) && !fs.readdirSync(dir).length && fs.rmdirSync(dir)

/**
 * Antigravity is no longer supported: removes what earlier versions installed for it. That means the
 * project's knowledge items and workflow wrappers, and the ai__toolbox entry in Antigravity's MCP config.
 * Everything else in those places is kept. Returns the removed paths.
 */
export function removeAntigravityLeftovers(project, home = os.homedir()) {
  const removed = []
  const knowledge = path.join(project, ".gemini", "antigravity", "knowledge")
  if (fs.existsSync(knowledge)) {
    for (const name of fs.readdirSync(knowledge)) {
      const dir = path.join(knowledge, name)
      const metadata = path.join(dir, "metadata.json")
      const ours = (name.startsWith("skill_") && fs.existsSync(metadata) && fs.readFileSync(metadata, "utf-8").includes(ANTIGRAVITY_KNOWLEDGE))
        || LEGACY_AGENTS.some((agent) => name === `agent_${agent.replace(/-agent$/, "")}`)
      if (ours) {
        fs.rmSync(dir, { recursive: true, force: true })
        removed.push(dir)
      }
    }
    removeDirIfEmpty(knowledge)
    removeDirIfEmpty(path.dirname(knowledge))
    removeDirIfEmpty(path.dirname(path.dirname(knowledge)))
  }
  const workflows = path.join(project, ".agents", "workflows")
  if (fs.existsSync(workflows)) {
    for (const name of fs.readdirSync(workflows).filter((f) => f.endsWith(".md"))) {
      const file = path.join(workflows, name)
      if (ANTIGRAVITY_WORKFLOW.test(fs.readFileSync(file, "utf-8"))) {
        fs.rmSync(file)
        removed.push(file)
      }
    }
    removeDirIfEmpty(workflows)
  }
  const mcp = path.join(home, ".gemini", "antigravity", "mcp_config.json")
  if (fs.existsSync(mcp)) {
    let config
    try {
      config = readJsonObject(mcp)
    } catch {
      return removed // not ours to repair; leave a malformed config untouched
    }
    if (config.mcpServers?.ai__toolbox) {
      delete config.mcpServers.ai__toolbox
      fs.writeFileSync(mcp, `${JSON.stringify(config, null, 2)}\n`)
      removed.push(`${mcp} (ai__toolbox entry)`)
    }
  }
  return removed
}

/** Copies the OpenCode plugins, pointing them at this checkout for the shared hook and tool code. */
export function installOpencodePlugins(repo, targetDir) {
  const source = path.join(repo, PROVIDERS.opencode.plugins)
  fs.mkdirSync(targetDir, { recursive: true })
  const names = fs.readdirSync(source).filter((f) => f.endsWith(".mjs") && !f.endsWith(".test.mjs")).sort()
  for (const name of names) {
    const content = fs.readFileSync(path.join(source, name), "utf-8").replaceAll(REPO_ROOT_PLACEHOLDER, repo)
    fs.writeFileSync(path.join(targetDir, name), content)
  }
  return names
}

function readJsonObject(file) {
  const raw = fs.existsSync(file) ? fs.readFileSync(file, "utf-8").trim() : ""
  if (!raw) return {}
  const data = JSON.parse(raw)
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error(`expected a JSON object in ${file}`)
  return data
}

function objectKey(config, key, file) {
  config[key] ??= {}
  if (typeof config[key] !== "object" || Array.isArray(config[key])) throw new Error(`expected '${key}' to be an object in ${file}`)
  return config[key]
}

/** Adds or replaces the ai__toolbox MCP entry in one client's config, keeping everything else. */
export function configureMcp(provider, file, repo) {
  const learnTool = path.join(repo, "tools", "learn-tool")
  if (!fs.existsSync(learnTool)) throw new Error(`missing learn-tool at ${learnTool}`)
  const args = ["--dir", learnTool, "--silent", "run", "mcp:start"]
  const { format } = PROVIDERS[provider].mcp
  fs.mkdirSync(path.dirname(file), { recursive: true })

  if (format === "codex") {
    const block = [CODEX_MCP_START, "[mcp_servers.ai__toolbox]", 'command = "pnpm"', `args = ${JSON.stringify(args)}`, CODEX_MCP_END].join("\n")
    const existing = fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : ""
    const start = existing.indexOf(CODEX_MCP_START)
    const end = existing.indexOf(CODEX_MCP_END)
    const updated = start !== -1 && end !== -1
      ? existing.slice(0, start) + block + existing.slice(end + CODEX_MCP_END.length)
      : (existing.trimEnd() ? `${existing.trimEnd()}\n\n` : "") + block
    fs.writeFileSync(file, `${updated.trimEnd()}\n`)
    return
  }

  const config = readJsonObject(file)
  if (format === "opencode") {
    objectKey(config, "mcp", file).ai__toolbox = { type: "local", command: ["pnpm", ...args], enabled: true }
    // Earlier versions pointed OpenCode at orchestrator-agent, which no longer exists.
    if (config.default_agent === "orchestrator-agent") delete config.default_agent
  } else {
    objectKey(config, "mcpServers", file).ai__toolbox = { command: "pnpm", args }
  }
  fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`)
}

/** Builds the local Codex marketplace (~/.ai-toolbox/codex-marketplace) that `codex plugin add` installs from. */
export function createCodexMarketplace(repo, root = path.join(toolboxHome(), "codex-marketplace")) {
  const plugin = path.join(root, "plugins", "ai-toolbox")
  fs.rmSync(plugin, { recursive: true, force: true })
  fs.mkdirSync(plugin, { recursive: true })
  for (const entry of [".codex-plugin", "hooks", "AGENTS.md", "README.md"]) {
    if (fs.existsSync(path.join(repo, entry))) fs.cpSync(path.join(repo, entry), path.join(plugin, entry), { recursive: true })
  }
  installSkills(repo, path.join(plugin, "skills"), "codex")
  const manifest = {
    name: MARKETPLACE_NAME,
    interface: { displayName: "AI Toolbox" },
    plugins: [{ name: "ai-toolbox", source: { source: "local", path: "./plugins/ai-toolbox" }, policy: { installation: "AVAILABLE" }, category: "Productivity" }],
  }
  fs.mkdirSync(path.join(root, ".agents", "plugins"), { recursive: true })
  fs.writeFileSync(path.join(root, ".agents", "plugins", "marketplace.json"), `${JSON.stringify(manifest, null, 2)}\n`)
  return root
}

/** Runs a command, returning {ok, output}. A missing binary is a failed run, not a crash. */
export function runCommand(cmd, args, { quiet = false } = {}) {
  const result = spawnSync(cmd, args, { encoding: "utf-8", stdio: quiet ? "pipe" : ["ignore", "inherit", "inherit"] })
  return { ok: result.status === 0, output: `${result.stdout ?? ""}${result.stderr ?? ""}` }
}

const opencodeRoot = (opts) => (opts.globalOpencode ? PROVIDERS.opencode.globalRoot() : path.join(opts.project, PROVIDERS.opencode.projectRoot))

/** Per-target install steps. `run` is injectable so tests never call the real CLIs. */
export const INSTALLERS = {
  claude(opts, { run = runCommand, log = console.log } = {}) {
    if (!run("claude", ["plugins", "marketplace", "add", CLAUDE_MARKETPLACE_SOURCE]).ok) run("claude", ["plugins", "marketplace", "update", MARKETPLACE_NAME])
    if (!run("claude", ["plugins", "install", MARKETPLACE_NAME, "--scope", "user"]).ok) {
      if (!run("claude", ["plugins", "enable", MARKETPLACE_NAME, "--scope", "user"]).ok) throw new Error("claude plugin install failed (is the claude CLI installed?)")
    }
    log("Claude Code: plugin installed from the ai-toolbox marketplace.")
  },
  codex(opts, { run = runCommand, log = console.log, repo = REPO_ROOT } = {}) {
    if (!opts.codexPlugin) {
      const skills = installSkills(repo, path.join(opts.project, PROVIDERS.codex.projectSkillsDir), "codex")
      removeLegacyAgents(opts.project, "codex")
      log(`Codex: ${skills.length} skills in ${path.join(opts.project, PROVIDERS.codex.projectSkillsDir)}`)
      return
    }
    const root = createCodexMarketplace(repo)
    const listed = run("codex", ["plugin", "marketplace", "list"], { quiet: true })
    const registered = listed.ok && listed.output.includes(MARKETPLACE_NAME)
      ? run("codex", ["plugin", "marketplace", "upgrade", MARKETPLACE_NAME], { quiet: true })
      : run("codex", ["plugin", "marketplace", "add", root], { quiet: true })
    const added = registered.ok || /already/i.test(registered.output) ? run("codex", ["plugin", "add", PLUGIN_REF], { quiet: true }) : registered
    if (!added.ok && !/already/i.test(added.output)) {
      log(`Codex: marketplace written to ${root}; finish with: codex plugin marketplace add ${root} && codex plugin add ${PLUGIN_REF}`)
      return
    }
    log(`Codex: plugin ${PLUGIN_REF} installed from ${root}`)
  },
  opencode(opts, { log = console.log, repo = REPO_ROOT } = {}) {
    const root = opencodeRoot(opts)
    const skills = installSkills(repo, path.join(root, "skills"), "opencode")
    removeLegacyAgents(root, "opencode")
    const plugins = installOpencodePlugins(repo, path.join(root, "plugins"))
    log(`OpenCode: ${skills.length} skills and ${plugins.length} plugins in ${root}`)
  },
}

/** --force-clean: remove what an earlier install of each target left behind. */
export function cleanTarget(target, opts, { run = runCommand, repo = REPO_ROOT } = {}) {
  const skills = fs.readdirSync(path.join(repo, "skills"))
  if (target === "claude") {
    run("claude", ["plugins", "disable", PLUGIN_REF, "--scope", "user"], { quiet: true })
    run("claude", ["plugins", "uninstall", PLUGIN_REF, "--scope", "user"], { quiet: true })
  } else if (target === "codex" && opts.codexPlugin) {
    fs.rmSync(path.join(toolboxHome(), "codex-marketplace"), { recursive: true, force: true })
    run("codex", ["plugin", "remove", PLUGIN_REF], { quiet: true })
    run("codex", ["plugin", "marketplace", "remove", MARKETPLACE_NAME], { quiet: true })
  } else if (target === "codex") {
    for (const name of skills) fs.rmSync(path.join(opts.project, PROVIDERS.codex.projectSkillsDir, name), { recursive: true, force: true })
    removeLegacyAgents(opts.project, "codex")
  } else if (target === "opencode") {
    const root = opencodeRoot(opts)
    for (const name of skills) fs.rmSync(path.join(root, "skills", name), { recursive: true, force: true })
    removeLegacyAgents(root, "opencode")
  }
}

/** Installs tool dependencies and databases once, then points each target's MCP config at this checkout. */
export function setupTools(targets, { run = runCommand, repo = REPO_ROOT, log = console.log } = {}) {
  const tools = path.join(repo, "tools")
  const steps = [
    ["pnpm", ["--dir", path.join(tools, "learn-tool"), "install", "--silent"]],
    ["node", [path.join(tools, "learn-tool", "src", "cli", "nkn.js"), "init"]],
    ["node", [path.join(tools, "analytics-tool", "src", "cli", "analytics-needs.js"), "init"]],
  ]
  for (const [cmd, args] of steps) {
    if (!run(cmd, args, { quiet: true }).ok) throw new Error(`${cmd} ${args.join(" ")} failed`)
  }
  for (const target of targets) {
    const file = PROVIDERS[target].mcp.config()
    configureMcp(target, file, repo)
    log(`${PROVIDERS[target].label}: ai__toolbox MCP configured in ${file}`)
  }
}

async function promptTargets() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  try {
    return parseTargets(await rl.question(`Install for which agents? (${PROVIDER_NAMES.join(", ")}, all; comma-separated): `))
  } finally {
    rl.close()
  }
}

export async function main(argv = process.argv.slice(2)) {
  let opts
  try {
    opts = parseArgs(argv)
    if (opts.help) {
      process.stdout.write(HELP)
      return 0
    }
    if (!opts.targets.length && process.stdin.isTTY) opts.targets = await promptTargets()
    if (!opts.targets.length) throw new UsageError("no targets selected (pass --targets)")
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    process.stderr.write(`install: ${error.message}\n\n${HELP}`)
    return 2
  }

  console.log(`Targets: ${opts.targets.join(", ")}`)
  const failures = []
  const attempt = (label, fn) => {
    try {
      fn()
    } catch (error) {
      failures.push(label)
      console.error(`${label} failed: ${error.message}`)
    }
  }
  attempt("Antigravity cleanup", () => {
    for (const removed of removeAntigravityLeftovers(opts.project)) console.log(`Removed Antigravity leftover: ${removed}`)
  })
  if (opts.forceClean) for (const target of opts.targets) attempt(`clean ${target}`, () => cleanTarget(target, opts))
  if (!opts.skipMcp) attempt("tools/MCP setup", () => setupTools(opts.targets))
  for (const target of opts.targets) attempt(target, () => INSTALLERS[target](opts))

  console.log(failures.length ? `\nFailed: ${failures.join(", ")}` : "\nAll requested AI Toolbox installs completed.")
  return failures.length ? 1 : 0
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main()
}
