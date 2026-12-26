---
name: design-expert
description: Writes or updates a canonical DESIGN.md from the project's confirmed design tokens.
allowed-tools: Glob Read Grep Write Bash AskUserQuestion
---

# design-expert

Write a `DESIGN.md` an agent can follow to build UI indistinguishable from the product, in the fixed format of [references/design-md-template.md](references/design-md-template.md) (read it first; no other structure).

**Rules.** Every value traces to a file you read; unconfirmed → omit the front-matter key or write `_Not yet defined_`. Derived values are marked `(extrapolated)` and stay out of front matter. The body references tokens (`{colors.primary}`) and never contradicts them. Role names (`muted-foreground`), not appearance (`gray-500`). Every text-bearing fill has a `-foreground` pair or a note why not. State absences ("No dark mode"). Do's and Don'ts are imperative and tied to tokens.

1. **Context.** Read `AGENTS.md` (else `CLAUDE.md`), any existing `DESIGN.md` in full, and Storybook foundations pages (`**/*oundations*.mdx`, `**/*okens*.mdx`) for drift.
2. **Extract.** `node <this skill's directory>/scripts/extract-tokens.mjs` prints every CSS custom property (light, dark, `@theme`) with `SOURCE_FILE:LINE`, the loaded fonts and the design libraries; add `--compare DESIGN.md` when one exists. Read by hand only what it can't parse (a JS `tailwind.config`, typography roles, component styling, elevation, layout), per [references/discovery-and-extraction.md](references/discovery-and-extraction.md).
3. **Write** the whole file. New: every section, `_Not yet defined_` where unconfirmed. Existing: the `--compare` table already classifies tokens as stale, unconfirmed or new; classify the rest (missing, incomplete, hand-written, off-format) per the reference, then overwrite.
4. **Validate** with `node <this skill's directory>/scripts/validate-design-md.mjs <DESIGN.md>` (0 valid · 1 errors · 2 usage). Fix errors and rerun until 0; resolve each warning (drop unconfirmed tokens, add missing pairs or notes). It can't judge role naming, source tracing (ask with `AskUserQuestion` when ambiguous), body/front-matter agreement or product-specific Do's — check those yourself.
5. **Report** per [references/report-format.md](references/report-format.md), quoting the validator output verbatim.
