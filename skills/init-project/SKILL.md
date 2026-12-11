---
name: init-project
description: Scans the current project, detects its stack and checks, and writes AGENTS.md so future sessions start with accurate context. Use on a new or unfamiliar codebase, or when AGENTS.md is missing or stale.
allowed-tools: Glob Read Grep Write Bash
---

# init-project

Every later session reads `AGENTS.md` before touching code, so it should state facts an agent would otherwise have to rediscover — and nothing it would have to unlearn. Write only what you confirmed in a file; leave out what you couldn't.

**Scan** manifests and config — dependency files, lockfiles, framework/build/test/lint config, CI workflows, Docker/deploy config, workspace files, `README.md`, and `.env.example` for variable names. `.env` files hold secrets; the guard blocks them and the example file has the keys anyway.

**Write `AGENTS.md`** at the root with what applies: project type; stack with real versions (language/runtime, framework, styling, data layer, testing, build, deploy); project structure (top-level directories and their purpose); environment variable names; development commands — marking which checks define "done" (types, lint, format, test, build).

**Make the checks runnable.** `verify-task` picks up package.json scripts named `types`/`typecheck`/`check:types`, `lint`/`check:lint`, `check:format`/`format:check`, `test` and `build`. When the real checks are something else (Python, Go, custom names), write `.ai-toolbox/project.json` as `{"verify": {"<name>": "<command>"}}`, and confirm with `node <verify-task skill dir>/scripts/verify.mjs`.

Report the detected stack, what was written, and what couldn't be determined.
