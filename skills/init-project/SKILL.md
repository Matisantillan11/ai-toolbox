---
name: init-project
description: Writes or updates a project's agent docs (AGENTS, CLAUDE, FOUNDATIONS, DESIGN, SEO, ACCESSIBILITY, SECURITY), per app in monorepos.
argument-hint: [--kind frontend|backend]
allowed-tools: Glob Read Grep Write Edit Bash AskUserQuestion
---

# init-project

Every later session reads these docs first: state facts it would otherwise rediscover and rules specific to this project, only what a file confirms. Scripts are in `<this skill's directory>/scripts/`.

1. **Scan:** `detect.mjs` (stack, packages and their kind; never read `.env`). Blank project: ask once, Next.js frontend or Node backend, and pass `--kind`.
2. **Plan:** `docs-plan.mjs [--kind …]` lists each doc, where it goes and how it's written. Quote it.
3. **Write** in that order: `FOUNDATIONS.md` via its best-practices skill; `DESIGN.md` via `design-expert`; the rest from the template shown, replacing every `{{…}}` with this project's facts. `AGENTS.md` last, routing to the docs beside it; its Stack table takes the versions `versions.mjs` resolves.
   **Update:** keep the content and generated blocks (Next.js `nextjs-agent-rules`); add only missing sections, under names the file already uses.
4. **Checks:** if `detect.mjs` finds none, write `.ai-toolbox/project.json` (`{"verify": {"<name>": "<command>"}}`) and run verify-task's `verify.mjs`.
5. **Gate:** `docs-check.mjs [--kind …]`; fix every gap.

Report the plan, the versions behind each `FOUNDATIONS.md`, and what couldn't be determined.
