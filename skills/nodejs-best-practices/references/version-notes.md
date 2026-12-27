# Version notes: Node, TypeScript, Hono, Drizzle

Rules that depend on the major version. A major not listed here: read its official docs or release notes before writing a rule for it, and say in the report that this file needs a new entry.

## Node.js

Use an Active or Maintenance LTS line (even majors). Pin it (`engines.node` and `.nvmrc`) so CI, Docker and local runs match.

| Major | Rules that apply |
|---|---|
| 22 (LTS) | Built-in `fetch`, `node:test`, `--watch`, `--env-file`. Type stripping exists from 22.18 (runs `.ts` with erasable syntax only); otherwise use `tsx` in dev. |
| 24 (LTS) | Type stripping on by default: run `.ts` directly in dev, only erasable TypeScript (no `enum`, `namespace`, parameter properties; enforce with `erasableSyntaxOnly`), relative imports keep the `.ts` extension and `rewriteRelativeImportExtensions` rewrites them for the build. |
| newer | Read the release notes and the "Modules: TypeScript" docs page for that major. |

Always: `node:` prefix for built-ins; ESM (`"type": "module"`); handle `SIGTERM` to close the server and the database pool.

## TypeScript

| Major | Rules that apply |
|---|---|
| 5.x | `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `isolatedModules`. 5.7+: `rewriteRelativeImportExtensions`. 5.8+: `erasableSyntaxOnly` for Node type stripping. |
| newer | Read the release notes for removed flags and new defaults before copying `tsconfig` settings. |

## Hono

| Major | Rules that apply |
|---|---|
| 4 | Node adapter `@hono/node-server` (`serve`). Group routes with `app.route()`. Validate with `hono/validator` or `@hono/zod-validator` (`zValidator("json", schema)`), never parse bodies by hand. Errors: throw `HTTPException`, map them in `app.onError`. Middleware: `secureHeaders()`, `bodyLimit()`, `cors()` with an explicit origin list. Test with `app.request()`. For a typed client, export the app type and use `hc`. |
| 5+ | Read the migration guide before writing rules; check every API above still exists as named. |

## Drizzle ORM and drizzle-kit

| Version | Rules that apply |
|---|---|
| 0.x (0.3x–0.4x) | `drizzle-kit generate` then `drizzle-kit migrate` (or `migrate()` at startup); `push` only for local throwaway databases. Relations via `relations()`; relational queries with `db.query.<table>`. Types from `$inferSelect` / `$inferInsert`. Transactions with `db.transaction(async (tx) => …)`, passing `tx` to repositories. |
| 1.x | Relations and the relational query API changed (`defineRelations`); read the 1.0 upgrade guide and check the drizzle-kit commands before writing rules. |

## PostgreSQL drivers

- `postgres` (postgres.js) or `pg` (node-postgres): one pool per process, sized by `{{env var}}`, created at startup and closed on shutdown. Never create a client per request.
- Parameter binding only: values never concatenated into SQL.

## Validation

- `zod` 3 vs 4: the APIs differ (error customization, `z.email()` / `z.iso.datetime()` top-level formats in 4). Check the installed major before writing schema examples.
