#!/usr/bin/env node
// PreToolUse hook for Claude Code and Codex (both send {tool_name, tool_input, cwd} on stdin).
// Exit 2 with the reason on stderr blocks the call and tells the agent why; anything else allows it.
// Nothing on stdout: hook stdout can be fed back into the model's context.
import { checkToolCall } from "./guard-core.mjs";

if (process.env.AI_TOOLBOX_GUARD === "off") process.exit(0);

let raw = "";
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let call;
  try {
    call = JSON.parse(raw || "{}");
  } catch {
    process.exit(0); // malformed hook input is the runtime's bug; never wedge the session on it
  }
  const reason = checkToolCall({ tool: call.tool_name, input: call.tool_input ?? {}, cwd: call.cwd || process.cwd() });
  if (reason) {
    process.stderr.write(`[ai-toolbox guard] ${reason}\n`);
    process.exit(2);
  }
  process.exit(0);
});
