// Single source for everything that differs between the supported agents.
// The installer, the hook contract tests and the docs all read this table:
// supporting a new agent starts with a new entry here.
import os from "node:os"
import path from "node:path"

const home = () => os.homedir()

export const PROVIDERS = {
  claude: {
    label: "Claude Code",
    // Claude Code loads this repo itself as a plugin (.claude-plugin/), so skills ship untouched.
    skillFields: null,
    hooks: "hooks/hooks.json",
    pluginEnv: "CLAUDE_PLUGIN_ROOT",
    mcp: { format: "claude", config: () => path.join(home(), ".claude.json") },
  },
  codex: {
    label: "Codex",
    // Codex reads name and description; copies keep only those so unknown keys can't break loading.
    skillFields: ["name", "description"],
    hooks: "hooks/codex-hooks.json",
    pluginEnv: "PLUGIN_ROOT",
    projectSkillsDir: ".agents/skills",
    legacyAgents: { dir: ".codex/agents", ext: ".toml" },
    mcp: { format: "codex", config: () => path.join(home(), ".codex", "config.toml") },
  },
  opencode: {
    label: "OpenCode",
    skillFields: ["name", "description"],
    // OpenCode has no hook config file: the same rules run as plugins copied from this directory.
    plugins: "hooks/opencode",
    projectRoot: ".opencode",
    globalRoot: () => path.join(home(), ".config", "opencode"),
    legacyAgents: { dir: "agents", ext: ".md" },
    mcp: { format: "opencode", config: () => path.join(home(), ".config", "opencode", "opencode.json") },
  },
}

export const PROVIDER_NAMES = Object.keys(PROVIDERS)

// Sub-agents earlier versions installed; the toolbox ships skills and tools only, so installs remove them.
export const LEGACY_AGENTS = [
  "bug-fix-agent", "component-scout-agent", "design-system-setup-agent", "feature-discovery-agent",
  "implement-task-agent", "orchestrator-agent", "plan-expert-agent", "verify-task-agent",
]

// Skills earlier versions shipped, with a phrase only the toolbox's copy contains, so installs remove
// stale copies without touching a user's own skill of the same name.
export const REMOVED_SKILLS = { "code-review": "Lint, types and tests are `verify-task`'s job" }

export const toolboxHome = () => process.env.AI_TOOLBOX_HOME_DIR || path.join(home(), ".ai-toolbox")
