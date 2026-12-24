---
name: a11y-auditor
description: Audits code, components, or screenshots for accessibility barriers following WCAG 2.2 (Levels A, AA, AAA). Runs a deterministic static scan first, then reviews only what code cannot decide. Detects the environment automatically — Web (HTML, React, Next.js, Tailwind) or Mobile (React Native, Expo, Swift, Kotlin).
argument-hint: [--level <A|AA|AAA>]
allowed-tools: Read Grep Glob Bash
---

# a11y-auditor

Find the barriers that stop people using the product with assistive tech, keyboard, zoom or low vision, as WCAG 2.2 criterion-referenced findings with a concrete fix each. A script decides what code can decide; you judge the rest, so the same input gives the same findings.

Usage: `/a11y-auditor [--level A|AA|AAA]`

## Step 1 — Conformance level and environment

Parse `$ARGUMENTS` for `--level` (`A`, `AA`, `AAA`); default `AA`. On an invalid value, tell the user and list the valid levels. Report only criteria at or below the target level.

Take the stack from the project instructions (`AGENTS.md`, else `CLAUDE.md`), because file extensions alone are ambiguous (`.tsx` in React Native is not web). Both web and mobile (e.g. Expo Web) → Web, and note the dual target. If the stack can't be established, say so and suggest `/init-project` rather than auditing against the wrong checklist.

## Step 2 — Deterministic scan (web files)

Run `node <this skill's directory>/scripts/a11y-scan.mjs <paths>` (default: the files or directories under review; `--json` for machine output). Exit 0 = no findings, 1 = findings, 2 = usage error. It scans `.html .jsx .tsx .vue .svelte` and covers: img alt (1.1.1), form labels (3.3.2), accessible names of buttons/links (4.1.2), positive tabindex (2.4.3), click handlers on non-interactive elements (2.1.1), html lang (3.1.1), autoplay media (1.4.2), aria-hidden on focusable elements (4.1.2), heading level skips (1.3.1).

Quote its output verbatim under the report's deterministic section. Its findings are violations without further debate, because a script already decided them; a heuristic that misfires is a false positive to flag, not to silently drop. Do not re-check these rules by reading code. Mobile-only projects have no scan; say so and go to Step 3.

## Step 3 — Judge what the script cannot

Read the checklist for the environment and review only what remains:
- Web: [references/wcag-checklist.md](references/wcag-checklist.md)
- Mobile (React Native, Expo, Swift, Kotlin): [references/mobile-checklist.md](references/mobile-checklist.md)

Focus on judgments: contrast in context (1.4.3, 1.4.11), meaningful alt text, focus order and visible focus (2.4.3, 2.4.7), reading order, reflow and zoom, target sizes, error handling and status messages, dynamic behavior (modals, live regions, route changes), and mobile stacks. Anything that needs a rendered page or a device goes under warnings as "manual verification needed", since static reading can't prove it either way. If `axe-core`, `eslint-plugin-jsx-a11y`, or `@testing-library/jest-dom` is present, mark which findings are automatable.

## Step 4 — Report

Use the format in [references/report-template.md](references/report-template.md). Order violations by impact: screen-reader blockers, keyboard, visual/contrast, then AAA enhancements.

When run directly by the user, offer to save the report as Markdown (default `docs/a11y-audit-report.md`). As part of a change's final check, just return the report. This skill audits and reports; applying fixes is a separate request, so the audit stays independent of the code it judges.
