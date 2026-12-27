## Architecture
`init-project` orchestrates; scripts decide what code can:
1. `detect.mjs` (extended): root facts plus `packages[]`, one per workspace package, each with `path`, `name`, `kind` and `stack`.
2. `docs-plan.mjs`: from detect, the docs to write: `{file, doc, variant, owner, status}`. `owner` is the template (`init-project`), `design-expert`, `nextjs-best-practices` or `nodejs-best-practices`.
3. The agent fills each doc from its template and the project's facts; owners write their own docs.
4. `docs-check.mjs` gates the result.
`versions.mjs` lives in `nodejs-best-practices` and `nextjs-best-practices` calls it as a sibling (as `apply` calls `propose`'s `change.mjs`).

## Data model / Interface contracts
- Kind: frontend when a package depends on next, nuxt, react-dom, vue, svelte, astro or @remix-run/*; backend when it depends on hono, express, fastify, koa or @nestjs/core, or on a database driver without a frontend; else library.
- Placement: single repo → every doc at the root. Monorepo → root `AGENTS.md` (monorepo variant) + `CLAUDE.md`; each package `AGENTS.md` + `CLAUDE.md`; frontend adds `FOUNDATIONS.md` (Next.js), `DESIGN.md`, `SEO.md`, `ACCESSIBILITY.md`, `SECURITY.md` (web); backend adds `FOUNDATIONS.md` (Node), `SECURITY.md` (api). A single-repo library also gets `FOUNDATIONS.md` (Node).
- Required headings per doc are exported from `docs-plan.mjs` and checked by `docs-check.mjs` and by the template tests.
- `versions.mjs --packages a,b [--node] [--cwd]`: `{name, version, major, source}`, source in installed · lockfile · range · latest · unknown. Exit 0 all resolved · 1 some unknown · 2 usage.

## Security & validation
`versions.mjs` sends only public package names to registry.npmjs.org and nodejs.org/dist/index.json, with a 5 s timeout; offline it reports `unknown` and never guesses. Templates never read `.env`, only `.env.example` names.

## Performance
N/A

## Rollback & rollout
Revert the skill files; generated docs live in user projects and are kept or deleted by their owners.

## Testing strategy
Fixtures for a single Next app, a single Hono API and an intervenia-shaped monorepo: detect kinds, plan placement, check gaps. `versions.mjs` with an injected fetch (no network in tests). Template tests: every template carries its doc's required headings.
