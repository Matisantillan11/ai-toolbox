---
name: design-system-docs
description: Audit a project's design system documentation against the canonical Storybook baseline (Storybook 10, addon-docs + addon-a11y + addon-vitest + Chromatic, Vitest browser project, CSF3 co-located stories with AllVariants and play-function tests, a Foundations MDX page mirroring DESIGN.md). A script computes the score; if Storybook exists the skill adds a file-level gap report, if not an exact setup plan that ends at the baseline.
allowed-tools: Glob Read Grep Bash
---

# design-system-docs

The baseline is [`references/storybook-baseline.md`](references/storybook-baseline.md), the only definition of "correct". The script decides everything code can decide and computes the score; you judge the rest.

## Step 1 — Run the audit script

```
node <this skill's directory>/scripts/storybook-audit.mjs [--cwd <project root>] [--json]
```

Quote its output verbatim at the top of the report. Do not recompute, adjust, or reword the score or any pass/fail line. Exit codes: 0 all items pass, 1 gaps, 2 no `package.json` or bad usage (stop and say so).

Scored items and weights: baseline section 11.

## Step 2 — Branch on the result

- `storybook: absent` → follow [`references/setup-plan.md`](references/setup-plan.md) and output the setup plan.
- `storybook: present` → Step 3.

## Step 3 — Judge what the script cannot

1. Read `AGENTS.md`, else `CLAUDE.md` (framework, styling, package manager, path alias) and `DESIGN.md`.
2. Every failing script item becomes a finding: `<path>` — current → expected — fix. Use the file paths the script lists.
3. Apply the judgement checks in [`references/gap-report.md`](references/gap-report.md): scripts, `main.*`/`preview.*` contents, story quality, docs clarity, POC isolation, `DESIGN.md` format.
4. Commands use the detected package manager.
5. Severity comes only from the table in `references/gap-report.md`.

## Step 4 — Report

Use the report template in `references/gap-report.md`. A finding exists only where the project differs from the baseline: no generic advice, and drop findings without a path. End with next steps ordered by severity.
