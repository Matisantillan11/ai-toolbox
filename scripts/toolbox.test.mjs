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
const listField = (fm, key) => [...(fm.match(new RegExp(`^${key}:\\n((?:\\s+- .+\\n?)*)`, "m"))?.[1] ?? "").matchAll(/- (.+)/g)].map((m) => m[1].trim())

const agents = readdirSync(repoPath("agents")).filter((f) => f.endsWith(".md"))
const skills = readdirSync(repoPath("skills"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)

// Budgets cap growth: every byte here is re-read by every hop that loads it.
const AGENT_BUDGET = 4_000
const SKILL_BUDGET = 10_500
const MODEL_ALIASES = new Set(["opus", "sonnet", "haiku", "inherit"])

test("agents: name matches file, model is an alias, preloaded skills exist, within budget", () => {
  for (const file of agents) {
    const text = read(`agents/${file}`)
    const fm = frontmatter(text)
    assert.equal(field(fm, "name"), file.replace(/\.md$/, ""), `${file}: name mismatch`)
    assert.ok(MODEL_ALIASES.has(field(fm, "model")), `${file}: model must be an alias (${[...MODEL_ALIASES]}), not a pinned id`)
    for (const skill of listField(fm, "skills")) assert.ok(skills.includes(skill), `${file}: preloads missing skill ${skill}`)
    assert.ok(text.length <= AGENT_BUDGET, `${file}: ${text.length} bytes > ${AGENT_BUDGET}`)
  }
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

test("no agent or skill instructs a git write or PR creation", () => {
  const files = [...agents.map((f) => `agents/${f}`), ...skills.map((d) => `skills/${d}/SKILL.md`)]
  for (const rel of files) {
    assert.doesNotMatch(read(rel), /`git (commit|push|add)\b|create-pr|gh pr create/, `${rel} tells the agent to commit, push or open a PR`)
  }
})

test("agent names referenced in the orchestrate skill exist", () => {
  for (const [, name] of read("skills/orchestrate/SKILL.md").matchAll(/\b([a-z-]+-agent)\b/g)) {
    assert.ok(agents.includes(`${name}.md`), `orchestrate references missing agent ${name}`)
  }
})

test("hook scripts referenced by hook configs exist", () => {
  for (const config of ["hooks/hooks.json", "hooks/codex-hooks.json"]) {
    for (const [, script] of read(config).matchAll(/\/(hooks\/[\w-]+\.mjs)/g)) {
      assert.ok(existsSync(repoPath(script)), `${config} references missing ${script}`)
    }
  }
})
