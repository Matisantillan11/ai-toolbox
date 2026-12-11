#!/usr/bin/env node
// Stop hook: the completion check for code-change turns. A turn needs it when the session is tagged
// with a code-change intent and the turn edited or delegated, or when nothing is tagged but the turn
// edited a non-doc file directly — so skipping orchestrate doesn't skip verification. Such a turn must
// end with the orchestrate report sections, and verify.mjs must have run on exactly that tree.
//
// Prompts can't guarantee a format; this can. It blocks at most once per stop (stop_hook_active),
// sending the specific gap back, so a run that can't satisfy it still ends instead of looping.
// Nothing on stdout except the block decision; every failure path allows the stop.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { readStamp, treeFingerprint } from "../skills/verify-task/scripts/verify.mjs";

export const REPORT_SECTIONS = ["Changes", "Verification", "Acceptance criteria", "Open risks", "Memory"];
const CODE_CHANGE_INTENTS = new Set(["new_feature", "quick_task", "implementation", "refactor", "bug_fix", "design_component"]);
// Same whole-line marker the analytics collector reads; inlined so the hook ships without analytics-tool.
const MARKER = /^[ \t]*\[ai-toolbox\] intent=([a-z_]+)[ \t]*$/gm;
const lastMarker = (text) => [...text.matchAll(MARKER)].at(-1)?.[1] ?? null;
const FILE_EDIT_TOOLS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
const DELEGATE_TOOLS = new Set(["Agent", "Task"]);
// Docs and plans don't need a test run; anything else edited counts as a code change.
const DOC_FILE = /\.(md|mdx|txt)$/i;

/**
 * Reads a Claude Code transcript: the session's latest intent marker (a task classified in one
 * turn is often implemented in the next, after the user confirms the plan), and what the current
 * turn — everything after the last real user prompt — edited directly or handed to a sub-agent.
 */
export function readTranscript(transcriptText) {
  const records = [];
  for (const line of String(transcriptText || "").split("\n")) {
    try {
      if (line.trim()) records.push(JSON.parse(line));
    } catch {}
  }
  const main = records.filter((r) => !r.isSidechain && (r.type === "user" || r.type === "assistant"));
  const isPrompt = (r) => r.type === "user" && !r.isMeta && !(Array.isArray(r.message?.content) && r.message.content.some((b) => b?.type === "tool_result"));
  let start = -1;
  for (let i = main.length - 1; i >= 0; i--) if (isPrompt(main[i])) { start = i; break; }
  const turn = main.slice(start + 1).filter((r) => r.type === "assistant");

  const contentOf = (r) => (Array.isArray(r.message?.content) ? r.message.content : []);
  const textsOf = (rs) => rs.flatMap(contentOf).filter((b) => b?.type === "text").map((b) => b.text);
  const tools = turn.flatMap(contentOf).filter((b) => b?.type === "tool_use");
  return {
    intent: lastMarker(textsOf(main.filter((r) => r.type === "assistant")).join("\n")),
    editedFiles: tools.filter((b) => FILE_EDIT_TOOLS.has(b.name)).map((b) => b.input?.file_path ?? b.input?.notebook_path).filter((f) => typeof f === "string"),
    delegated: tools.some((b) => DELEGATE_TOOLS.has(b.name)),
    lastText: textsOf(turn).at(-1) ?? "",
  };
}

/** Section headings missing from the report. */
export function missingSections(message) {
  return REPORT_SECTIONS.filter((name) => !new RegExp(`^#{1,4}\\s+${name}\\b`, "im").test(message));
}

/** @param {{intent: string | null, editedFiles: string[], delegated: boolean}} turn */
export function needsCheck({ intent, editedFiles, delegated }) {
  if (intent === null) return editedFiles.some((file) => !DOC_FILE.test(file));
  return CODE_CHANGE_INTENTS.has(intent) && (editedFiles.length > 0 || delegated);
}

/**
 * @param {{intent: string | null, editedFiles: string[], delegated: boolean, lastText: string, stamp: {tree: string} | null, tree: string | null}} state
 * @returns {string | null} Why the stop is blocked, or null to allow it.
 */
export function reportProblems(state) {
  if (!needsCheck(state)) return null;
  const { intent, lastText, stamp, tree } = state;
  const problems = [];
  const missing = missingSections(lastText);
  if (missing.length) problems.push(`the final report is missing: ${missing.map((s) => `## ${s}`).join(", ")}`);
  if (tree && stamp?.tree !== tree) problems.push("verify.mjs has not run on the current working tree (run verify-task on the final diff)");
  if (!problems.length) return null;
  const untagged = intent === null ? " Code was edited without an [ai-toolbox] intent line; add one so usage is attributed." : "";
  return `ai-toolbox completion check: ${problems.join("; ")}.${untagged}`;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  if (process.env.AI_TOOLBOX_GUARD === "off") process.exit(0);
  let raw = "";
  process.stdin.on("data", (chunk) => (raw += chunk));
  process.stdin.on("end", () => {
    try {
      const input = JSON.parse(raw || "{}");
      if (input.stop_hook_active || !input.transcript_path) process.exit(0);
      const turn = readTranscript(fs.readFileSync(input.transcript_path, "utf-8"));
      const cwd = input.cwd || process.cwd();
      const lastText = typeof input.last_assistant_message === "string" ? input.last_assistant_message : turn.lastText;
      const reason = needsCheck(turn) ? reportProblems({ ...turn, lastText, stamp: readStamp(cwd), tree: treeFingerprint(cwd) }) : null;
      if (reason) process.stdout.write(JSON.stringify({ decision: "block", reason }));
    } catch {
      // A guard that crashes must not trap the session.
    }
    process.exit(0);
  });
}
