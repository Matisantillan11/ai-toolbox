{{Keep any generated block a tool owns (Next.js writes one between `<!-- BEGIN:nextjs-agent-rules -->` and `<!-- END:nextjs-agent-rules -->`) exactly as it is, above everything else. Delete this line.}}

# {{App name}} — agent guide

{{One line: what this app is. Package manager: **{{pnpm}}**. In a monorepo, link the root guide: "The repo-wide guide is [`../../AGENTS.md`](../../AGENTS.md)."}}

## Stack

Resolved versions (installed, else locked), checked by `docs-check.mjs`: update this table in the same change that bumps a dependency.

| Area | Package | Version |
|---|---|---|
| {{Runtime}} | `node` | {{the pinned version}} |
| {{one row per framework, styling and data package, then the test runner and key tooling, e.g. Framework}} | `{{next}}` | {{16.4.6, from versions.mjs, never a range}} |

## Commands

| Task | Command |
|---|---|
| {{Dev server}} | `{{pnpm dev}}` |
| {{Types / Lint / Format / Tests / Build: only the scripts that exist}} | `{{command}}` |

## Project documentation

Read only the docs whose bucket matches the task; the rest wastes context.

### Always read

- [`FOUNDATIONS.md`](./FOUNDATIONS.md): {{what it rules, in one line}}. Read before creating, naming or placing any file.
- {{CONTRIBUTION.md or other always-relevant docs, if they exist}}

### Read when the task touches it

| Doc | Read when the change touches… |
|---|---|
| {{one row per sibling doc that exists: DESIGN.md (styling, tokens, the design system), ACCESSIBILITY.md (any UI), SEO.md (routes, metadata, public content), SECURITY.md (endpoints, auth, data access, env vars, user input)}} | {{trigger}} |

## Non-negotiables

{{5–9 numbered rules an agent must never break here, each one line and specific to this app, drawn from FOUNDATIONS / SECURITY / ACCESSIBILITY: e.g. reuse before you write; where feature code lives; Server Components by default; every endpoint authenticates, authorizes, validates and returns a DTO; WCAG 2.2 AA; no secrets in client env vars, new vars in `.env.example`; ship tests with behavior. End with: "If a rule is missing or ambiguous, stop and ask, then record the answer in the right doc."}}

## Definition of done

- [ ] {{every check command above}} passes.
- [ ] Files placed and named per FOUNDATIONS.
- [ ] {{one line per applicable area: UI changes keyboard-tested and checked against DESIGN.md; new routes have metadata and loading/error states; endpoints authenticate, authorize, validate and return a DTO}}
- [ ] Docs updated if you introduced or changed a convention.
