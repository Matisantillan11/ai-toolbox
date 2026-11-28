import path from "node:path"
import { pathToFileURL } from "node:url"

const AI_TOOLBOX_REPO_ROOT = "__AI_TOOLBOX_REPO_ROOT__"
const GUARD_CORE_URL = pathToFileURL(path.join(AI_TOOLBOX_REPO_ROOT, "hooks/guard-core.mjs"))

// Same rules as the Claude Code / Codex PreToolUse hook; throwing blocks the tool call.
export const AiToolboxGuardPlugin = async ({ directory, worktree }) => {
  if (process.env.AI_TOOLBOX_GUARD === "off") return {}
  const { checkToolCall } = await import(GUARD_CORE_URL.href)
  return {
    "tool.execute.before": async (input, output) => {
      const reason = checkToolCall({ tool: input.tool, input: output.args ?? {}, cwd: directory || worktree })
      if (reason) throw new Error(`[ai-toolbox guard] ${reason}`)
    },
  }
}
