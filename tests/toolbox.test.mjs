import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import path from "node:path"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import test from "node:test"
import { fileURLToPath } from "node:url"

// Structural checks for the prompts themselves: broken references and prompt bloat
// fail here instead of surfacing as a confused agent mid-run.

const repoPath = (rel) => fileURLToPath(new URL(`../${rel}`, import.meta.url))
const read = (rel) => readFileSync(repoPath(rel), "utf-8")
const frontmatter = (text) => text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ""
const field = (fm, key) => fm.match(new RegExp(`^${key}:\\s*(.+)$`, "m"))?.[1]?.trim()

const skills = readdirSync(repoPath("skills"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)

// Budget caps growth: a skill is loaded into the session that uses it, so every byte is paid per use.
const SKILL_BUDGET = 10_500

test("skills only: no fixed sub-agent roles or scripted workflows ship with the toolbox", () => {
  for (const dir of ["agents", "workflows"]) assert.ok(!existsSync(repoPath(dir)), `${dir}/ is back; let Claude delegate instead`)
})

test("skills: SKILL.md with matching name and description, within budget", () => {
  for (const dir of skills) {
    assert.ok(existsSync(repoPath(`skills/${dir}/SKILL.md`)), `skills/${dir}/SKILL.md missing`)
    const text = read(`skills/${dir}/SKILL.md`)
    const fm = frontmatter(text)
    assert.equal(field(fm, "name"), dir, `skills/${dir}: name mismatch`)
    assert.ok(field(fm, "description"), `skills/${dir}: description missing`)
    assert.ok(text.length <= SKILL_BUDGET, `skills/${dir}: ${text.length} bytes > ${SKILL_BUDGET}`)
  }
})

test("skills carry no role personas or urgency boosters", () => {
  for (const dir of skills) {
    const text = read(`skills/${dir}/SKILL.md`)
    assert.doesNotMatch(text, /\*?\*?Role:\*?\*?|\b(IMPORTANT|CRITICAL|MUST|NEVER)\b/, `skills/${dir} uses a role persona or booster`)
  }
})

test("no skill instructs a git write or PR creation", () => {
  for (const dir of skills) {
    const rel = `skills/${dir}/SKILL.md`
    assert.doesNotMatch(read(rel), /`git (commit|push|add)\b|create-pr|gh pr create/, `${rel} tells the agent to commit, push or open a PR`)
  }
})

test("skills referenced in backticks by orchestrate exist", () => {
  for (const [, name] of read("skills/orchestrate/SKILL.md").matchAll(/`([a-z]+(?:-[a-z0-9]+)+)`/g)) {
    if (["explore", "impact", "propose", "apply", "sync", "unslop", "frontend-craft", "component-scout", "design-system-setup", "verify-task", "security-auditor", "a11y-auditor"].includes(name)) {
      assert.ok(skills.includes(name), `orchestrate references missing skill ${name}`)
    }
  }
})

test("the report format in orchestrate is the one the Stop hook enforces", async () => {
  const { REPORT_SECTIONS } = await import("../hooks/report-guard.mjs")
  const text = read("skills/orchestrate/SKILL.md")
  for (const section of REPORT_SECTIONS) assert.match(text, new RegExp(`^## ${section}$`, "m"), `orchestrate report lacks ## ${section}`)
})

test("hook scripts referenced by hook configs exist", () => {
  for (const config of ["hooks/hooks.json", "hooks/codex-hooks.json"]) {
    for (const [, script] of read(config).matchAll(/\/(hooks\/[\w-]+\.mjs)/g)) {
      assert.ok(existsSync(repoPath(script)), `${config} references missing ${script}`)
    }
  }
})

test("the SessionStart context only names intents the analytics DB accepts", async () => {
  const { INTENTS } = await import("../tools/analytics-tool/src/analytics/intents.js")
  const { SESSION_INTENTS, SESSION_CONTEXT } = await import("../hooks/session-start.mjs")
  for (const intent of SESSION_INTENTS) assert.ok(INTENTS.includes(intent), `session-start names unknown intent ${intent}`)
  for (const intent of SESSION_INTENTS) assert.ok(SESSION_CONTEXT.includes(intent))
  assert.match(SESSION_CONTEXT, /orchestrate/)
})

// Agent Skills front matter: what each runtime reads. Unknown keys are a typo or an unsupported feature.
const SKILL_KEYS = new Set(["name", "description", "allowed-tools", "argument-hint", "disable-model-invocation", "user-invocable", "license", "compatibility", "metadata"])

test("skills: front matter keys are known, name is kebab-case, description fits the spec limit", () => {
  for (const dir of skills) {
    const fm = frontmatter(read(`skills/${dir}/SKILL.md`))
    for (const [, key] of fm.matchAll(/^([\w-]+):/gm)) assert.ok(SKILL_KEYS.has(key), `skills/${dir}: unknown front matter key ${key}`)
    assert.match(dir, /^[a-z0-9]+(-[a-z0-9]+)*$/)
    assert.ok(dir.length <= 64)
    assert.ok(field(fm, "description").length <= 1024, `skills/${dir}: description over 1024 chars`)
  }
})

test("skills: every bundled path a SKILL.md mentions (references/, scripts/) exists", () => {
  for (const dir of skills) {
    for (const [, rel] of read(`skills/${dir}/SKILL.md`).matchAll(/(?:^|[\s(`'"/])((?:references|scripts)\/[\w./-]+\.\w+)/g)) {
      // Skills install side by side, so a path may belong to a sibling skill (init-project → verify-task's verify.mjs).
      const owners = skills.filter((s) => existsSync(repoPath(`skills/${s}/${rel}`)))
      assert.ok(owners.length > 0,`skills/${dir}/SKILL.md mentions missing ${rel}`)
    }
  }
})

test("skills: bundled scripts are zero-dependency ESM (node: builtins or relative imports only)", () => {
  for (const dir of skills) {
    const scriptsDir = repoPath(`skills/${dir}/scripts`)
    if (!existsSync(scriptsDir)) continue
    for (const file of readdirSync(scriptsDir).filter((f) => f.endsWith(".mjs"))) {
      for (const [, spec] of read(`skills/${dir}/scripts/${file}`).matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
        assert.ok(spec.startsWith("node:") || spec.startsWith("."), `skills/${dir}/scripts/${file} imports ${spec}`)
      }
    }
  }
})

test("skills: Codex metadata (agents/openai.yaml) names the skill it belongs to", () => {
  for (const dir of skills) {
    const yaml = read(`skills/${dir}/agents/openai.yaml`)
    for (const key of ["display_name", "short_description", "default_prompt"]) assert.match(yaml, new RegExp(`^  ${key}: "`, "m"), `skills/${dir}: ${key}`)
    assert.match(yaml, new RegExp(`\\$${dir}\\b`), `skills/${dir}: default_prompt does not invoke $${dir}`)
  }
})

test("versions: every plugin and marketplace manifest carries the same version", () => {
  const claude = JSON.parse(read(".claude-plugin/plugin.json")).version
  const market = JSON.parse(read(".claude-plugin/marketplace.json"))
  assert.match(claude, /^\d+\.\d+\.\d+$/)
  assert.equal(JSON.parse(read(".codex-plugin/plugin.json")).version, claude, ".codex-plugin/plugin.json")
  assert.equal(market.metadata.version, claude, "marketplace metadata.version")
  for (const plugin of market.plugins) assert.equal(plugin.version, claude, `marketplace plugin ${plugin.name}`)
})

test("hooks: each agent's config wires session context, guard and completion check through its plugin root", async () => {
  const { PROVIDERS } = await import("../scripts/providers.mjs")
  for (const [name, provider] of Object.entries(PROVIDERS).filter(([, p]) => p.hooks)) {
    const { hooks } = JSON.parse(read(provider.hooks))
    const commands = (event) => (hooks[event] ?? []).flatMap((group) => group.hooks.map((h) => h.command))
    for (const [event, script] of [["SessionStart", "session-start"], ["UserPromptSubmit", "orchestrate-nudge"], ["PreToolUse", "guard"], ["Stop", "report-guard"]]) {
      assert.ok(commands(event).some((c) => c.includes(`/hooks/${script}.mjs`)), `${name}: ${event} does not run ${script}.mjs`)
    }
    for (const command of Object.keys(hooks).flatMap(commands)) assert.ok(command.includes(provider.pluginEnv), `${name}: ${command} ignores $${provider.pluginEnv}`)
  }
  assert.ok(existsSync(repoPath(PROVIDERS.opencode.plugins)))
})

test("hooks: SessionStart prints the shared context and nothing else", async () => {
  const { SESSION_CONTEXT } = await import("../hooks/session-start.mjs")
  const out = execFileSync("node", [repoPath("hooks/session-start.mjs")], { encoding: "utf-8" })
  assert.equal(out, `${SESSION_CONTEXT}\n`)
})

test("docs: local Markdown links and the paths AGENTS.md names resolve", () => {
  for (const doc of ["README.md", "AGENTS.md", "docs/DEVELOP.md", "bench/README.md"]) {
    const text = read(doc)
    for (const [, target] of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      if (/^[a-z]+:/.test(target)) continue
      // Relative to the linking doc, the way Markdown resolves it.
      assert.ok(existsSync(repoPath(path.posix.join(path.posix.dirname(doc), target))), `${doc} links to missing ${target}`)
    }
    for (const [, rel] of text.matchAll(/`((?:docs|scripts|hooks|tests|tools)\/[\w./-]+\.(?:md|mjs|json))`/g)) {
      // A skill's own `scripts/...` is named relative to that skill (verify-task's scripts/verify.mjs).
      const found = existsSync(repoPath(rel)) || skills.some((s) => existsSync(repoPath(`skills/${s}/${rel}`)))
      assert.ok(found, `${doc} names missing ${rel}`)
    }
  }
})

test("one runtime: no Python in the toolbox, and the installer only knows the supported agents", async () => {
  const tracked = execFileSync("git", ["ls-files"], { cwd: repoPath(""), encoding: "utf-8" }).split("\n")
  assert.deepEqual(tracked.filter((f) => f.endsWith(".py")), [])
  assert.doesNotMatch(read("install.sh"), /python/)
  const { PROVIDER_NAMES } = await import("../scripts/providers.mjs")
  assert.deepEqual(PROVIDER_NAMES, ["claude", "codex", "opencode"])
})
