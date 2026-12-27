# {{Project name}} monorepo

A {{workspace tool, e.g. [pnpm workspace](https://pnpm.io/workspaces)}}. Every deployable lives in its own package under `{{apps/}}`; code shared between them lives under `{{packages/}}`.

## Packages

| Package | Path | What it is |
|---|---|---|
| {{`@scope/web`}} | {{`apps/web/`}} | {{one line, with its stack}} |

{{How the packages depend on each other, e.g. "The web imports only the API's router type; runtime code shared by both comes from `@scope/contracts`. The API never imports from the web."}}

## Project documentation

### Always read

- {{CONTRIBUTION.md or other repo-wide docs, if they exist}}

Each package has its own `AGENTS.md` with the docs that govern code inside it. Read the one for the package you're touching, not the others:

- [`{{apps/web/AGENTS.md}}`](./{{apps/web/AGENTS.md}}): {{what it covers}}.

## Workspace rules

- {{Package manager only; how shared versions are pinned (e.g. pnpm `catalog:`); where to install a dependency (`pnpm --filter <pkg> add <dep>`); what belongs in the root package.json}}.
- {{How to run commands: from the root for every package, or filtered to one}}.
- {{Shared config (Prettier, TypeScript base, ESLint) and where it lives}}.
- {{Local services (Docker Compose) and deploy docs, if they exist}}.
