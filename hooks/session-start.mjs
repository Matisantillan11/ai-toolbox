#!/usr/bin/env node
// SessionStart hook for Claude Code and Codex: plain stdout becomes session context in both.
// One source for the text, so the agents can't drift apart; tests check every intent it names.
import fs from "node:fs"
import { fileURLToPath } from "node:url"

export const SESSION_INTENTS = [
  "new_feature", "quick_task", "implementation", "refactor", "bug_fix",
  "design_component", "design_system", "code_review", "knowledge_management", "unknown",
]

export const SESSION_CONTEXT = [
  "ai-toolbox: for code-change work (features, fixes, refactors, UI) use the orchestrate skill; it ends at an uncommitted, verified diff.",
  `Tag such work with a line [ai-toolbox] intent=<intent> (${SESSION_INTENTS.join(", ")}) so token usage is attributed to it.`,
  "When a task teaches something the next session would otherwise relearn (a convention, a gotcha, a decision), record it: in the project docs if the project keeps conventions there, else with nkn_learn (project: the repo directory name, or shared for cross-project lessons).",
].join(" ")

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(`${SESSION_CONTEXT}\n`)
}
