# Version notes: Next.js, React, Tailwind

Rules that depend on the major version. When `node_modules/next/dist/docs/` exists, it describes the installed version exactly: prefer it over this file. A major not listed here: read its official docs or upgrade guide before writing a rule, and say in the report that this file needs a new entry.

## Next.js

| Major | Rules that apply |
|---|---|
| 14 | App Router; request APIs (`params`, `searchParams`, `cookies()`, `headers()`) are synchronous; `fetch` is cached by default unless opted out. |
| 15 | Request APIs are **async**: `await params`, `await searchParams`, `await cookies()`, `await headers()`. `fetch` and GET Route Handlers are **not** cached by default: opt in explicitly. App Router requires React 19. `next/form` for search-style forms. |
| 16 | Middleware is renamed **`proxy.ts`** (optimistic redirects only; real checks stay on the server). Turbopack is the default bundler. Next ships its docs in `node_modules/next/dist/docs/` and `next dev` writes a generated block into `AGENTS.md` (between `BEGIN:nextjs-agent-rules` / `END:nextjs-agent-rules`): keep that block, never edit inside it. Check the bundled docs for caching (`"use cache"`, Cache Components) and linting before writing rules about them. |
| newer | Read the upgrade guide in the bundled or official docs first. |

Always: Server Components by default; Server Actions and Route Handlers are public endpoints (`SECURITY.md`); every page exports metadata (`SEO.md`).

## React

| Major | Rules that apply |
|---|---|
| 18 | `forwardRef` for refs on function components; form state by hand. |
| 19 | Actions: `useActionState`, `useFormStatus`, `useOptimistic`; `use()` for promises and context; `ref` is a regular prop (no `forwardRef` in new code). If the React Compiler is installed, don't add manual memoization. |
| newer | Read the release notes first. |

## Tailwind CSS

| Major | Rules that apply |
|---|---|
| 3 | `tailwind.config.js` holds the theme; `@tailwind base/components/utilities`. |
| 4 | CSS-first configuration: `@import "tailwindcss";` and tokens in `@theme` inside CSS; no JS config by default. Tokens come from `DESIGN.md`. |

## TypeScript

- 5.x: `strict`, `noUncheckedIndexedAccess`; Next generates route types: use the generated page and layout prop types where the installed version provides them instead of hand-typing `params`.
