---
name: nextjs-best-practices
description: Writes or updates a Next.js FOUNDATIONS.md for the installed versions, or the latest stable on a blank project.
argument-hint: [<app dir>]
allowed-tools: Read Grep Glob Write Edit Bash
---

# nextjs-best-practices

`FOUNDATIONS.md` is the code-level rulebook agents read before creating, naming or placing a file. Next.js changes conventions between majors (request APIs, caching, middleware), so the rules must match the version the app really runs.

**1. Versions.** From the app's folder, run `node <this skill's directory>/../nodejs-best-practices/scripts/versions.mjs --node --packages next,react,react-dom,typescript,tailwindcss,zod,vitest,@tanstack/react-query` (add the data and UI libraries the app uses). It resolves installed → lockfile → package.json range, and for a blank project the latest stable. Quote it. `unknown` means offline: say so and ask before assuming a version.

**2. Rules for those versions.** [references/version-notes.md](references/version-notes.md) covers the majors it names. When Next ships its docs in `node_modules/next/dist/docs/`, they are the source of truth for the installed version: read the relevant guide before writing a rule. For a major the notes don't name, read those docs or the official ones (or a docs MCP such as context7) first. Never write a version-specific rule from memory alone; cite the version next to each one.

**3. The project's own conventions.** In an existing app, read the code first: where features live, naming, how data is read and written, how forms, errors and loading states are done. A consistent existing convention wins over the template's default unless it breaks a security or accessibility rule; an inconsistent one goes under *Open questions*. A blank project takes the template's defaults.

**4. Write it** from [references/foundations-template.md](references/foundations-template.md), at the app's root (in a monorepo, `apps/<web>/FOUNDATIONS.md`). Replace every `{{…}}` with this project's facts; drop sections that don't apply. Every path, script and name in it must exist. Updating an existing file: keep its content, add the missing sections, and list contradictions under *Open questions* instead of overwriting them. Visual tokens belong in `DESIGN.md`, not here.

**5. Check** with `node <this skill's directory>/../init-project/scripts/docs-check.mjs --file <path> --doc FOUNDATIONS.md` and fix what it lists.

Report the versions used and their source, what was added or kept, and the open questions.
