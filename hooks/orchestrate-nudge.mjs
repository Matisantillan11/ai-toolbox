#!/usr/bin/env node
// UserPromptSubmit hook for Claude Code and Codex: points engineering prompts at the `orchestrate` skill.
//
// Agents pick skills from their description, but a long user or project instruction file can
// outweigh it and the toolbox goes unused. When the prompt looks like engineering work, this adds
// one line of context asking the agent to start with orchestrate. It never blocks the prompt,
// keeps no state, and never writes or sends the prompt anywhere; it only matches it in memory.
// OpenCode gets the same instruction from hooks/opencode/orchestrate-plugin.mjs.
//
// Rules this file keeps:
//   1. Stdout is model context on UserPromptSubmit: print only the JSON below (both agents parse it).
//   2. Never fail the session: every path exits 0.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const SELF = fileURLToPath(import.meta.url)

// `\b` is ASCII-only in JavaScript, so a word ending in an accent ("Revisá", "corregí") has no
// boundary. These letter-aware edges replace it.
const START = "(?<![\\p{L}\\p{N}_])"
const END = "(?![\\p{L}\\p{N}_])"
const word = (alternatives) => new RegExp(`${START}(${alternatives.join("|")})${END}`, "iu")

// A GitHub issue or PR: a URL, "issue #42", "PR #7" or a bare "#42".
const TICKET = /(github\.com\/[\w.-]+\/[\w.-]+\/(issues|pull)\/\d+|(^|\s)#\d+\b|\b(issue|pr)\s*#?\d+\b)/i

// Engineering verbs and nouns, English and Spanish. Stems end before any accented letter,
// and `\p{L}*` takes the rest of the word.
const WORK = word([
  "implement\\p{L}*", "fix(es|ed|ing)?", "bug\\p{L}*", "refactor\\p{L}*", "feature", "ticket", "issue",
  "pull request", "PR", "code review", "review\\p{L}*", "tests?", "e2e", "deploy\\p{L}*",
  "build", "migrat\\p{L}*", "endpoint", "components?", "hotfix",
  "arregl\\p{L}*", "correg\\p{L}*", "corrig\\p{L}*", "funcionalidad", "revis\\p{L}*",
  "prueba\\p{L}*", "componentes?", "migraci\\p{L}*",
])

// A prompt that opens with a question word asks; it does not ask for work.
const QUESTION = new RegExp(`^[¿¡\\s]*(how|what|why|where|which|who|c[oó]mo|qu[eé]|por qu[eé]|d[oó]nde|cu[aá]l\\p{L}*|qui[eé]n)${END}`, "iu")
// "when" / "cuándo" also open conditional orders ("When the build fails, fix it"),
// so they count as a question only when the prompt ends in "?".
const CONDITIONAL = new RegExp(`^[¿¡\\s]*(when|cu[aá]ndo)${END}`, "iu")

export const NUDGE =
  "This prompt looks like engineering work. Unless an ai-toolbox skill is already running for it in this session, " +
  "invoke the ai-toolbox `orchestrate` skill first ($orchestrate in Codex); it reads the project context and picks the right skills, " +
  "and ends at an uncommitted, verified diff. If the request is only a question or a lookup, answer it directly instead."

/** Skill folder names; an unreadable folder only loses the "names a skill" check. */
function skillNames() {
  try {
    return fs.readdirSync(path.join(path.dirname(SELF), "..", "skills"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
  } catch {
    return []
  }
}

/**
 * Whether the prompt already names a toolbox skill: its plugin id (ai-toolbox:code-review), a
 * Codex mention ($code-review), or a name next to the word "skill" ("the code-review skill",
 * "la skill de bug-fix").
 */
function namesSkill(text, names) {
  if (text.includes("ai-toolbox:")) return true
  if (!names.length) return false
  const name = `(${names.join("|")})` // folder names are [a-z0-9-], safe inside a regex
  return new RegExp(`(\\$${name}${END}|${START}(skills?\\s+(de\\s+)?${name}|${name}\\s+skills?)${END})`, "iu").test(text)
}

/** Decides whether a prompt is engineering work that should start with orchestrate. */
export function shouldNudge(prompt, names = skillNames()) {
  const text = String(prompt || "").trim()
  if (!text) return false
  if (text.startsWith("/")) return false // a typed slash command already chose its skill
  if (namesSkill(text, names)) return false
  if (TICKET.test(text)) return true
  if (QUESTION.test(text)) return false
  if (CONDITIONAL.test(text) && text.endsWith("?")) return false
  return WORK.test(text)
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === SELF) {
  let raw = ""
  process.stdin.setEncoding("utf8")
  process.stdin.on("data", (chunk) => (raw += chunk))
  process.stdin.on("end", () => {
    try {
      const { prompt } = JSON.parse(raw || "{}")
      if (shouldNudge(prompt)) {
        process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: NUDGE } }))
      }
    } catch {
      // Malformed input: add nothing, never break the turn.
    }
  })
}
