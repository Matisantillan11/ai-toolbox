import path from "node:path"
import { pathToFileURL } from "node:url"

const AI_TOOLBOX_REPO_ROOT = "__AI_TOOLBOX_REPO_ROOT__"
const SESSION_START_URL = pathToFileURL(path.join(AI_TOOLBOX_REPO_ROOT, "hooks/session-start.mjs"))

// OpenCode's counterpart of the SessionStart + UserPromptSubmit hooks: the same session context,
// which tells the agent to start code-change work with the orchestrate skill, on every model request.
// shortcut: experimental.chat.system.transform can't see the prompt, so the line is unconditional; move to
// the V2 ctx.session.hook("prompt") with shouldNudge from hooks/orchestrate-nudge.mjs when OpenCode drops V1.
export const AiToolboxOrchestratePlugin = async () => {
  const { SESSION_CONTEXT } = await import(SESSION_START_URL.href)
  return {
    "experimental.chat.system.transform": async (_input, output) => {
      output.system.push(SESSION_CONTEXT)
    },
  }
}
