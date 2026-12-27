---
name: nodejs-best-practices
description: Writes or updates a Node + TypeScript, Hono, Drizzle, PostgreSQL FOUNDATIONS.md for the installed versions, or the LTS on a blank project.
argument-hint: [<app dir>]
allowed-tools: Read Grep Glob Write Edit Bash
---

# nodejs-best-practices

`FOUNDATIONS.md` is the code-level rulebook agents read before creating, naming or placing a file. It must match the versions the project really runs: a rule for the wrong major is worse than no rule.

**1. Versions.** From the app's folder, run `node <this skill's directory>/scripts/versions.mjs --node --packages typescript,hono,@hono/node-server,drizzle-orm,drizzle-kit,postgres,pg,zod,vitest` (add any other framework the app uses). It resolves installed → lockfile → package.json range, and for a blank project the latest stable and the current Node LTS. Quote it. `unknown` means offline: say so and ask before assuming a version.

**2. Rules for those versions.** [references/version-notes.md](references/version-notes.md) covers the majors it names. For a major it doesn't name, or any API you're unsure of, read the package's own docs (`node_modules/<pkg>/` README or bundled docs, the official site, or a docs MCP such as context7 when available) before writing a rule. Never write a version-specific rule from memory alone; cite the version next to each one.

**3. The project's own conventions.** In an existing app, read the code first: module layout, naming, how routes, repositories, errors and env vars are done today. A consistent existing convention wins over the template's default unless it breaks a security rule; a convention applied inconsistently goes under *Open questions*. A blank project takes the template's defaults.

**4. Write it** from [references/foundations-template.md](references/foundations-template.md), at the app's root (in a monorepo, `apps/<api>/FOUNDATIONS.md`). Replace every `{{…}}` with this project's facts and drop sections that don't apply (no database → no *Database*). Every path, script and name in it must exist. Updating an existing file: keep its content, add the missing sections, and list contradictions under *Open questions* instead of overwriting them.

**5. Check** with `node <this skill's directory>/../init-project/scripts/docs-check.mjs --file <path> --doc FOUNDATIONS.md` and fix what it lists.

Report the versions used and their source, what was added or kept, and the open questions.
