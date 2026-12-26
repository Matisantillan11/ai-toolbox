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
  "ai-toolbox: code changes use the orchestrate skill; tag them on their own line",
  `[ai-toolbox] intent=<${SESSION_INTENTS.join("|")}>.`,
  "Save lessons in project docs, else nkn_learn.",
].join(" ")

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(`${SESSION_CONTEXT}\n`)
}
