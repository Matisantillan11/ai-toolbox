# Judgement checks and report format

The audit script owns dependencies, `main.*`, `preview.*`, Chromatic, Vitest browser config, story presence, CSF3, `AllVariants`, `play`, and Foundations tokens. This file covers what it cannot decide. Read configs and story files in full; do not infer from `package.json`.

## Judgement checks

- **Scripts**: `storybook`, `build-storybook`, `test:storybook` exist; `test` runs the storybook Vitest project; `chromatic` when installed. `CHROMATIC_PROJECT_TOKEN` in CI.
- **Framework fit**: framework package matches the stack (`@storybook/nextjs` webpack on Next.js → `@storybook/nextjs-vite`). Nothing from the baseline section 1 deprecated table.
- **`main.*` contents**: `stories` globs cover every co-located location and `stories/**/*.mdx`; `_pocs/**` globs when `_pocs/` exists; `staticDirs`; `core.disableTelemetry: true`.
- **`preview.*` contents**: imports the app's global stylesheet; `tags: ["autodocs"]`; `controls.matchers`; `storySort.order` starts with `"Foundations"` and puts `"POCs"` last; global decorators only wrap providers every story needs; dark mode toggle iff `DESIGN.md` declares dark mode.
- **Testing**: separate jsdom project importing `@testing-library/jest-dom/vitest`; `vitest.shims.d.ts`. With Bash allowed and deps installed, run `<pm> test:storybook` and record failures verbatim.
- **Specs**: each UI component has a co-located `*.spec.*`.
- **Story quality**: apply the 11 rules in baseline section 7 to every story file (JSDoc on non-default stories, `fn()` callbacks, role-based queries, `screen` for portals, stateful demos, decorators). `_pocs/` stories also follow section 10.
- **Docs clarity**: `docs.description.component` names the primitive and the `DESIGN.md` tokens; Foundations values (not just names) match `DESIGN.md`; Do's and Don'ts and the "Design system vs POCs" note present when relevant.
- **POC isolation** (only if `_pocs/` exists): `grep -rnE "from ['\"][^'\"]*_pocs/" --include='*.ts' --include='*.tsx' --include='*.mdx' . | grep -v "^./_pocs/" | grep -v node_modules` is empty; every POC story title starts with `POCs/`; `DESIGN.md` documents no POC.
- **DESIGN.md format**: YAML front matter with `colors`/`typography`/`rounded`/`spacing`; body Overview → Do's and Don'ts. Missing or off-format → first critical finding: `Run /design-expert`.

## Severity

| Severity | Condition |
| --- | --- |
| ❌ Critical | Storybook ≤ 8 · wrong/deprecated framework package · global CSS not imported · no addon-vitest/test integration · `DESIGN.md` missing/off-format · core primitive (Button, Input, Select, Dialog, Tooltip, Card, Badge) without a story · code outside `_pocs/` imports from `_pocs/` |
| ⚠️ High | Missing addon-a11y or addon-docs · deprecated addon present · no Foundations page or drift · interactive component without `play` · multi-axis component without `AllVariants` · UI component without a spec · `_pocs/` missing from globs or storySort · POC story not titled `POCs/` |
| 💡 Medium | Missing JSDoc on stories · missing `docs.description.component` · callbacks not `fn()` · storySort not pinned · no Chromatic |

## Report

```
## Storybook Audit

<script output, verbatim>

**Framework:** <package> · **Package manager:** <pm> · **DESIGN.md:** <canonical ✅ | off-format ⚠️ | missing ❌>

### ❌ Critical
- `<path>` — <current> → <expected>. Fix: <exact change or command>

### ⚠️ High
- `<path>` — …

### 💡 Medium
- `<path>` — …

### Next steps (in order)
1. <highest-severity fix>
```

Package manager: `pnpm-lock.yaml` → pnpm, `bun.lock*` → bun, `yarn.lock` → yarn, `package-lock.json` → npm.
