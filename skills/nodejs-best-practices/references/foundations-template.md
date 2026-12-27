# Foundations

This document is the code-level rulebook for `{{package name}}`: how files are named, how code is organized on disk, and the conventions every change is expected to follow. It complements {{links to the sibling docs that exist: SECURITY.md, CONTRIBUTION.md}}.

If a rule here is missing or ambiguous for a case you're working on, raise it instead of guessing, then add the resolution back to this document.

## Principles

- **Check for shared code before creating anything new.** Search {{the shared folders, e.g. `src/db/`, `src/types.ts`, the module's `utils/`}} for a util, type, constant or query that already does the job; reuse or extend it.
- **Prefer shared over duplicated.** Code used by more than one module is extracted, not copied.
- **KISS and SOLID.** Each unit is as simple as the requirement allows, has one responsibility, and depends on the small inputs it needs.
- **Strict TypeScript.** `strict: true` stays on. Types are explicit at module boundaries; no `any`, no `@ts-ignore` / `@ts-expect-error` to silence an error.

## Runtime

- {{Node version and source (engines, .nvmrc), how TypeScript runs in dev (native type stripping, tsx) and in production (tsc build to dist/)}}.
- {{Module system and import rules, e.g. ESM, relative imports with the `.ts` extension, `node:` prefix for built-ins}}.
- {{Entry points, e.g. `src/main.ts` starts the server, `src/server.ts` builds it so tests call `app.request()` without listening}}.

## Architecture

{{One paragraph: the feature unit (a module folder per feature), the layers and their dependency direction (route → service → repository → db; never the reverse), and what is shared.}}

```
{{the real src/ tree, one line per folder with its purpose}}
```

## File naming

- Files are **kebab-case** and descriptive, with no type segment (`auth.ts`, not `auth.router.ts`), except test suffixes: `.spec.ts` for behavior, `.test.ts` for an isolated unit.
- {{Project-specific exceptions}}.

## Module structure

{{The files a module may contain and what each holds, e.g. `<module>.ts` (routes), `types.ts`, `constants.ts`, `schemas.ts`, `repository.ts`, `utils/`; one file of a kind sits flat, more than one gets a folder; tests next to the file they cover.}}

## Naming

- {{Function verbs (`get*` for reads, `create*`/`update*`/`delete*` for writes), the Hono context name, exported router and constant names, named exports only}}.

## HTTP

- {{Framework and adapter (Hono on `@hono/node-server`), how routes are registered, the input validation middleware, the error shape (`HTTPException` / JSON `{ error }`), never leaking internals}}.
- Every endpoint authenticates, authorizes, validates and returns a DTO: see `SECURITY.md`.

## Database

- {{ORM and driver (Drizzle + postgres / pg), where the client is created and how it reaches handlers (injected, never a global import)}}.
- {{Schema layout (tables per domain file, naming: snake_case in SQL, camelCase in TS), primary keys, audit columns, soft delete if used}}.
- Row types are inferred (`$inferSelect` / `$inferInsert`), never hand-written. Queries go through the query builder; no string-built SQL.
- Queries live in the module's repository and take the database as their first argument, so tests can replace it.
- **Migrations** are generated (`{{generate command}}`), reviewed and committed; never edit an applied migration. `push` is for throwaway local databases only.

## Environment

- Required variables are read once at startup through a `get*` function that throws when missing, so a misconfigured server fails fast. {{Where they are read}}.
- Every new variable goes in `{{.env.example path}}` with an empty value and a one-line comment. Never read or commit `.env`.

## Documentation

- Exported utils, repository functions and middlewares get a JSDoc comment (what it does, `@param`, `@returns`, `@throws`). Inside handlers, comment only the non-obvious why.

## Testing

- **{{Test runner}}**, tests next to the file they cover. Every endpoint ships with a spec that calls it as a client would ({{e.g. `app.request()` or the router's caller}}), asserting status, body and side effects.
- {{How the database is handled in tests: mocked repository, a disposable database, PGlite}}.
- Prefer behavior specs over narrow unit tests; a `.test.ts` only for an isolated function with tricky internals.

## Open questions

Flagged rather than decided; resolve them and move them into the sections above:

- {{Conventions applied inconsistently, gaps found while writing this file, or "None right now."}}
