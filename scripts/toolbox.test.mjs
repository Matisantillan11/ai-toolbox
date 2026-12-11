import assert from "node:assert/strict"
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
    if (["feature-discovery", "plan-expert", "component-scout", "design-system-setup", "code-review", "verify-task", "security-auditor", "a11y-auditor"].includes(name)) {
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

test("the SessionStart reminder only names intents the analytics DB accepts", async () => {
  const { INTENTS } = await import("../analytics-tool/src/analytics/intents.js")
  for (const config of ["hooks/hooks.json", "hooks/codex-hooks.json"]) {
    const command = JSON.parse(read(config)).hooks.SessionStart[0].hooks[0].command
    const named = command.match(/\(([a-z_, ]+)\)/)[1].split(", ")
    for (const intent of named) assert.ok(INTENTS.includes(intent), `${config} names unknown intent ${intent}`)
  }
})
