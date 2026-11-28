// Shared guard rules for every runtime: Claude Code and Codex call hooks/guard.mjs,
// OpenCode calls opencode-plugin/guard-plugin.mjs. Returns a reason to block, or null.
// Agent runs end at an uncommitted, verified diff, so git history and secrets are off-limits.
import os from "node:os";
import path from "node:path";

const GIT_OPTS = String.raw`(?:\s+(?:-C|-c|--git-dir|--work-tree)\s+\S+|\s+--?[\w-]+(?:=\S+)?)*`;
const BLOCKED_COMMANDS = [
  [new RegExp(String.raw`\bgit${GIT_OPTS}\s+(commit|push|rebase|merge|cherry-pick|revert)\b`), "git history changes are left to the user"],
  [new RegExp(String.raw`\bgit${GIT_OPTS}\s+reset\b[^;&|]*--hard`), "git reset --hard discards uncommitted work"],
  [new RegExp(String.raw`\bgit${GIT_OPTS}\s+clean\b[^;&|]*\s-\w*f`), "git clean -f deletes untracked work"],
  [new RegExp(String.raw`\bgit${GIT_OPTS}\s+branch\b[^;&|]*\s-D\b`), "force-deleting branches is left to the user"],
  [new RegExp(String.raw`\bgit${GIT_OPTS}\s+stash\s+(drop|clear)\b`), "dropping stashes discards work"],
  [/\bgh\s+pr\s+(create|merge)\b/, "pull requests are opened by the user with the project's own tooling"],
];

const SECRET_FILE = /^\.env(\.[\w.-]+)?$/;
const SAFE_SECRET_FILE = /^\.env\.(example|sample|template|defaults)$/;
const SECRET_IN_COMMAND = /(?:^|[\s'"=:/<>(])(\.env(?:\.[\w.-]+)?)(?=$|[\s'"|;&)<>])/g;
const PATH_KEYS = ["file_path", "filePath", "path", "notebook_path"];

/** @param {string} name */
function isSecretFile(name) {
  return SECRET_FILE.test(name) && !SAFE_SECRET_FILE.test(name);
}

/** @param {{tool?: string, input?: Record<string, unknown>, cwd?: string}} call */
export function checkToolCall({ input = {}, cwd = process.cwd() } = {}) {
  for (const key of PATH_KEYS) {
    if (typeof input[key] === "string" && isSecretFile(path.basename(input[key]))) {
      return `blocked: ${input[key]} may hold secrets; agents never read or edit .env files (use .env.example)`;
    }
  }

  const command = Array.isArray(input.command) ? input.command.join(" ") : input.command;
  if (typeof command !== "string") return null;

  for (const [pattern, reason] of BLOCKED_COMMANDS) {
    if (pattern.test(command)) return `blocked: ${reason}. Leave the change uncommitted and report it.`;
  }
  for (const [, file] of command.matchAll(SECRET_IN_COMMAND)) {
    if (isSecretFile(file)) return `blocked: ${file} may hold secrets; agents never read or edit .env files`;
  }
  return checkRecursiveRm(command, cwd);
}

// shortcut: a token-level check, not a shell parser; variables and subshells are not expanded.
/** @param {string} command @param {string} cwd */
function checkRecursiveRm(command, cwd) {
  for (const segment of command.split(/&&|\|\||[;|\n]/)) {
    const tokens = segment.trim().split(/\s+/);
    const at = tokens.findIndex((t) => t === "rm" || t.endsWith("/rm"));
    if (at === -1) continue;
    const args = tokens.slice(at + 1);
    if (!args.some((a) => /^-\w*[rR]/.test(a) || a === "--recursive")) continue;
    for (const target of args.filter((a) => !a.startsWith("-"))) {
      const expanded = target.replace(/^["']|["']$/g, "").replace(/^(~|\$HOME|\$\{HOME\})(?=\/|$)/, os.homedir());
      const resolved = path.resolve(cwd, expanded);
      const rel = path.relative(cwd, resolved);
      if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel) || /^[*.]+$/.test(expanded)) {
        return `blocked: rm -r on ${target} reaches outside the working directory`;
      }
    }
  }
  return null;
}
