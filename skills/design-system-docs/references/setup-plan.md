# Setup plan

**B1 — Framework package**: Next.js → `@storybook/nextjs-vite` · React + Vite → `@storybook/react-vite` · Vue 3 + Vite → `@storybook/vue3-vite` · Nuxt → `@storybook-vue/nuxt` · SvelteKit → `@storybook/sveltekit` · Svelte + Vite → `@storybook/svelte-vite` · Angular → `@storybook/angular` · React Native (web preview) → `@storybook/react-native-web-vite` · Web components / plain → `@storybook/web-components-vite`, `@storybook/html-vite`.

Non-Vite frameworks (Angular, webpack) can't use `addon-vitest` — substitute `@storybook/test-runner` and say so.

**B2 — Inventory**
- Classify UI components: core primitives (Button, Input, Select, Checkbox, Dialog, Tooltip, Badge, Card), composites, layout/navigation.
- Read 3 representative components: variant axes (`cva` keys), states, controlled props, portals, required providers.
- Note jsdom gaps (cmdk → `ResizeObserver`, `scrollIntoView`; Radix Select → pointer capture).

**B3 — Plan.** Every step is a concrete command or a file with final content (baseline adapted to framework, stylesheet path, alias, public dir).

```
## Storybook Setup Plan

### Context
- Framework: <stack> → <framework package>
- Package manager: <pm>
- Global stylesheet: <path>
- DESIGN.md: <canonical | off-format | missing>
- UI components: <n> (<core list>)

### Phase 1 — Install
1. `<pm-dlx> storybook@latest init` (`pnpm dlx` · `bunx` · `yarn dlx` · `npx`) — accept Docs and Test features; delete the generated example stories.
2. `<pm-exec> storybook add @storybook/addon-a11y` (`<pm-exec>` = `pnpm exec` · `bunx` · `yarn` · `npx` — runs the locally installed Storybook, never a different version)
3. `<pm-exec> storybook add @storybook/addon-vitest` — confirms the Vitest browser project and Playwright.
4. `<pm> add -D @chromatic-com/storybook chromatic eslint-plugin-storybook` (Chromatic optional).
5. Remove anything init added that is on the deprecated list.

### Phase 2 — Configure (write these files exactly)
- `.storybook/main.ts` — <baseline §3 adapted>
- `.storybook/preview.tsx` — <baseline §4 adapted: stylesheet path, providers>
- `vitest.config.mts`, `vitest.setup.ts`, `vitest.shims.d.ts` — <baseline §5 adapted, stubs for the gaps found in B2>
- `package.json` scripts — <baseline §2>
- ESLint storybook config — <baseline §9>

### Phase 3 — Foundations page
- `stories/foundations.mdx` built from DESIGN.md per baseline §8. Prerequisite: canonical DESIGN.md (run /design-expert first if not).

### Phase 4 — Stories + specs (one task per component, core primitives first)
| Component | Variant axes | Required stories | play tests | Spec |
| --------- | ------------ | ---------------- | ---------- | ---- |
| Button    | variant × size | AllVariants, one per variant, Disabled, IconOnly, AsLink | Clickable, DisabledIsNotClickable | render + variants snapshot |

### Phase 5 — CI gate
- CI runs `<pm> test` (unit + storybook projects) and `<pm> build-storybook`.
- Chromatic runs on PRs once `CHROMATIC_PROJECT_TOKEN` is set.
- Rule for contributors: a UI component PR without a co-located story and spec is not mergeable.
```

**B4 — Summary**: docs that exist today (good / partial / missing per area), the first phase to execute, and — if DESIGN.md is missing/off-format — `Run /design-expert before Phase 3.`
