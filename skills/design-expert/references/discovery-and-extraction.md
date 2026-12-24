# Discovery and extraction

Higher priority wins on conflict.

| # | Source | Globs / signals |
| --- | --- | --- |
| 1 | Runtime theme tokens | `app/globals.css`, `**/globals.css`, `**/theme.css`, `**/variables.css`, `:root {`, `.dark {`, `[data-theme`, `@theme` |
| 2 | Theme config | `tailwind.config.*`, `theme.{ts,js}`, `tokens.{ts,js,json}`, `*.tokens.json`, `style-dictionary.config.*`, `createTheme(`, `definePreset(` |
| 3 | Component source | `components/ui/**`, `src/components/ui/**`, `lib/ui/**` — `cva(`, `*-variants.constants.*`, class strings |
| 4 | Font loading | `next/font`, `fonts.googleapis.com`, `@fontsource/*`, `@font-face` |
| 5 | Brand assets | `public/brand/**`, `app/icon.*`, `public/logo*` |
| 6 | Existing docs | `DESIGN.md`, `FOUNDATIONS.md`, `stories/**/*.mdx`, `docs/design/**` |

From `package.json` record: component/headless library (`@radix-ui/*`, `@mui/*`, `@headlessui/*`, `vuetify`), variant tooling (`class-variance-authority`, `tailwind-merge`, `clsx`), icons (`lucide-*`, `@heroicons/*`), theming (`next-themes`), Tailwind major (v4 = CSS-first `@theme`). Non-web stacks (React Native, Swift, Kotlin): map the same categories to their theme objects; the output format is unchanged.

## Extraction

Read every file found and build `TOKEN | VALUE | SOURCE_FILE:LINE`; drop rows without a source.

- **Colors**: every semantic variable, light and dark values. One value style per file: `var(--color-*)` if tokens swap at runtime, else resolved hex.
- **Typography**: families and loaded weights; derive roles from usage (hero/`h1`, card titles, labels/buttons, body, captions/tooltips) with size, weight, line-height, tracking.
- **Radius**: every token; order by usage count (`Grep -c "rounded-<key>"`) and assign each tier its real use.
- **Spacing**: base unit; recurring card/button paddings.
- **Elevation**: `shadow-*` usages by surface (resting, hover, floating, overlay); none means shadow-free.
- **Layout**: container max-width, gutters, breakpoints (custom or framework default; say which).
- **Components**: each primitive with confirmed styling: fill, text, border, radius, padding, variants, states.
- **Dark mode**: strategy and mechanism.
- **Brand**: logo files/variants; quote the canonical SVG if small and authoritative.

## Updating an existing file

Classify each difference, then overwrite the whole file (never old and new structure side by side):

| Class | Action |
| --- | --- |
| Stale | Source disagrees: use the source value |
| Missing | Template section/key absent: add |
| Incomplete | Placeholder but source now has data: populate |
| New | Source data never covered: add |
| Hand-written | Rationale not derivable from source: preserve verbatim |
| Off-format | Valid content in a non-template structure: migrate |
