# Foundations

This document is the code-level rulebook for `{{app name}}`: how files are named, how code is organized on disk, and the conventions every change is expected to follow. It complements {{links to the sibling docs that exist: DESIGN.md (visual tokens), ACCESSIBILITY.md, SEO.md, SECURITY.md, CONTRIBUTION.md}}; this file is about the code itself.

If a rule here is missing or ambiguous for a case you're working on, raise it instead of guessing, then add the resolution back to this document.

## Principles

- **Check for shared code before creating anything new.** Search {{the shared layers, e.g. `components/ui/`, `components/`, `hooks/`, `utils/`}} and the feature's own folder for a component, hook, util, type or constant that already does the job; reuse or extend it.
- **Prefer shared over duplicated.** Anything reused by a second feature is promoted to a shared layer, not copied.
- **KISS and SOLID.** No speculative abstractions; one responsibility per file; extend through props and composition.
- **Strict TypeScript.** `strict: true` stays on; explicit types at module boundaries; no `any`, no `@ts-ignore`.
- **Accessible, indexable and secure by default**: {{links to ACCESSIBILITY.md, SEO.md, SECURITY.md}}.

## Architecture

**{{The feature unit, e.g. a route folder in `app/` with `_`-prefixed kind folders (`_components/`, `_hooks/`, `_services/`, `_actions/`, `_schemas/`)}}.** Shared, domain-agnostic code lives in the top-level shared layers.

```
{{the real top-level tree, one line per folder with its purpose}}
```

- **Entry files stay thin.** `page.tsx` / `layout.tsx` read params, call the feature's data functions, render its components and export metadata; no business logic inline.
- **Dependency direction is one-way:** `app/` → shared layers. Shared layers never import from `app/`; sibling features never import each other's private folders.
- **Server-only code is marked** with `import "server-only";` so a client import fails the build.

### Where does this file go?

| It is… | Put it in |
|---|---|
| {{feature component, hook, schema, data access, action}} | {{its folder}} |
| {{design-system component}} | {{e.g. `components/ui/<name>/`}} |
| {{shared hook / util / icon}} | {{its folder}} |

## File naming

- {{Files are kebab-case (`order-summary.tsx`); components export PascalCase names; hooks are `use-<thing>.ts`}}.
- Tests: `.spec.tsx` for behavior (preferred), `.test.ts` for an isolated unit; stories `.stories.tsx` next to the component.
- Next.js special files keep their names (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`, `route.ts`).

## Components

- {{The design-system layer: where it lives, how a component is structured (folder per component, variants), whether stories are required}}.
- Use the design-system component instead of a raw element or a hand-rolled overlay. Styling uses `DESIGN.md` tokens only.

## React & Next.js practices

{{The Next.js and React versions this file is written for.}}

**Rendering**
- **Server Components by default.** `"use client"` only on the smallest leaf that needs state, effects, event handlers or browser APIs; pass server content to client wrappers as `children`.
- Props crossing the server → client boundary are serializable and minimal (DTOs).
- Every route segment that loads data has a loading state (`loading.tsx` or `<Suspense>`) and an `error.tsx`; missing entities call `notFound()`.
- `next/link`, `next/image`, `next/font` and `next/script` instead of raw `<a>` (internal), `<img>`, font links or `<script>`.

**Data**
- **Reads:** {{e.g. Server Components call the feature's data functions directly; Client Components use the data library's hooks}}. Never `useEffect` + `fetch` for data.
- **Writes:** {{Server Actions with `<form action>` + `useActionState`, or the API client's mutations}}. Both are public endpoints: see `SECURITY.md`. Revalidate what changed.
- Validate input on the server with the feature's schema, even when the client validated too.

**React**
- Derive values during render; don't mirror props into state. `useEffect` only syncs with something outside React.
- Stable ids as `key`, never the index for dynamic lists.
- No `useMemo` / `useCallback` / `memo` by default: only for a measured problem{{, or never when the React Compiler is enabled}}.

## Testing

- **{{Test runner + Testing Library}}**; every feature ships with a behavior spec, querying by role and accessible name.
- {{Storybook / visual tests if present, and which components require stories}}.

| Coverage | Verdict |
|---|---|
| Spec + unit tests | Ideal |
| Spec only | Meets the bar |
| Unit only | Only when no user-observable behavior exists |
| None | Rejected unless the PR explains why |

## Open questions

Flagged rather than decided; resolve them and move them into the sections above:

- {{Conventions applied inconsistently, gaps found while writing this file, or "None right now."}}
