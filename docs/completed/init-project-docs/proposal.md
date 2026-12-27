# init-project writes the agent docs

## Why

Every project needs the same set of agent docs to rule how agents work in it, and today they are written by hand per project. `init-project` only writes `AGENTS.md`, and its scan doesn't see the stacks inside a monorepo's workspaces.

## Context

- `skills/init-project/scripts/detect.mjs` reads only the root `package.json`: on intervenia it reports `framework: none`, missing `apps/web` (next 16.4.6) and `apps/api` (hono 4, drizzle-orm 0.45, postgres).
- Reference docs: spar (`AGENTS.md`, `CLAUDE.md` = `@AGENTS.md`, `FOUNDATIONS.md`, `DESIGN.md`, `SEO.md`, `SECURITY.md`, `ACCESSIBILITY.md`); intervenia's monorepo split (root `AGENTS.md` + per-app `AGENTS.md`/`FOUNDATIONS.md`, `DESIGN.md` only in `apps/web`) and its backend rules (`apps/api/FOUNDATIONS.md`).
- `design-expert` already writes and validates `DESIGN.md` (`validate-design-md.mjs`); spar's `DESIGN.md` uses that same format.

## Scope

- `init-project` plans, writes or updates `AGENTS.md`, `CLAUDE.md`, `FOUNDATIONS.md`, `DESIGN.md`, `SEO.md`, `SECURITY.md` and, for frontend apps, `ACCESSIBILITY.md`, specific to the project, from templates based on spar.
- Monorepo: the root keeps only the shared docs (`AGENTS.md`, `CLAUDE.md`); each app or package gets its own.
- New skills `nextjs-best-practices` and `nodejs-best-practices` write `FOUNDATIONS.md` for the installed versions, or the current LTS / latest stable on a blank project.
  **Out of scope:** `CONTRIBUTION.md`; stacks other than Next.js and Node + TS (Hono, Drizzle, PostgreSQL).

## Impact

Tier: medium
Stack: backend
Changes an existing skill's output (`init-project`) and `detect.mjs`'s shape, adds two skills; no data or security surface. `versions.mjs` reads the public npm registry and nodejs.org on blank projects, sending package names only.

## Acceptance criteria

- [ ] `detect.mjs` lists each workspace package with its kind (frontend / backend / library) and stack versions
- [ ] `docs-plan.mjs` places AGENTS and CLAUDE at the root and every doc by kind in each app for a monorepo, all docs at the root for a single app, and marks each file create or update
- [ ] Frontend apps get `DESIGN.md`, `SEO.md`, `ACCESSIBILITY.md` and the web `SECURITY.md`; backend apps get the API `SECURITY.md`; library packages get only `AGENTS.md` and `CLAUDE.md`
- [ ] `docs-check.mjs` exits 1 on a missing required section, a broken local link, a leftover `{{placeholder}}` or a `CLAUDE.md` without `@AGENTS.md`, and 0 on a complete set
- [ ] `versions.mjs` resolves installed → lockfile → package.json range → latest, Node LTS on a blank project, and reports `unknown` offline
- [ ] `nextjs-best-practices` and `nodejs-best-practices` exist with a FOUNDATIONS template and version notes
- [ ] Existing docs are updated, never overwritten: user content and the `next dev` generated block are kept
- [ ] `node skills/verify-task/scripts/verify.mjs` passes
