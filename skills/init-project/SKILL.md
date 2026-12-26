---
name: init-project
description: Detects the stack and checks and writes AGENTS.md when missing or stale.
allowed-tools: Glob Read Grep Write Bash
---

# init-project

Every later session reads `AGENTS.md` before touching code, so it should state facts an agent would otherwise have to rediscover — and nothing it would have to unlearn. Write only what you confirmed in a file; leave out what you couldn't.

**Scan** with `node <this skill's directory>/scripts/detect.mjs`: stack with real versions, package manager, workspaces, check commands, env var names (from `.env.example`; never read `.env`), top-level directories, CI and deploy files. Its output is the source for those facts; read `README.md` and the directories only for what it can't say, such as each directory's purpose.

**Write `AGENTS.md`** at the root with what applies: project type; stack with real versions (language/runtime, framework, styling, data layer, testing, build, deploy); project structure (top-level directories and their purpose); environment variable names; development commands — marking which checks define "done" (types, lint, format, test, build).

**Make the checks runnable.** `verify-task` picks up package.json scripts named `types`/`typecheck`/`check:types`, `lint`/`check:lint`, `check:format`/`format:check`, `test` and `build`. When `detect.mjs` lists no checks or the real ones are something else (Python, Go, custom names), write `.ai-toolbox/project.json` as `{"verify": {"<name>": "<command>"}}`, and confirm with `node <verify-task skill dir>/scripts/verify.mjs`.

Report the detected stack, what was written, and what couldn't be determined.
