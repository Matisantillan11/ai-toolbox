---
name: a11y-auditor
description: WCAG 2.2 audit of code, components or screenshots, web or mobile. Static scan first, then review.
argument-hint: [--level <A|AA|AAA>]
allowed-tools: Read Grep Glob Bash
---

# a11y-auditor

WCAG 2.2 findings, each with its criterion and a concrete fix. A script decides what code can; you judge the rest. Audit only: fixes are a separate request.

1. **Level and stack.** `--level A|AA|AAA` (default `AA`; invalid → list the valid ones); report criteria at or below it. Run `node <this skill's directory>/scripts/a11y-context.mjs --level <level>`: it picks the checklist from the dependencies (not extensions: `.tsx` may be React Native; web + mobile → Web, noting both; unknown → suggest `init-project`) and computes the exact contrast of every color / `-foreground` token pair, light and dark. Quote it; its failures are violations.
2. **Scan (web).** `node <this skill's directory>/scripts/a11y-scan.mjs <paths>` (0 clean · 1 findings · 2 usage) over `.html .jsx .tsx .vue .svelte`: alt, labels, accessible names, tabindex, click on non-interactive, lang, autoplay, aria-hidden focusables, heading skips. Quote it verbatim; its findings are violations (flag misfires, don't drop them) and aren't re-checked by hand. Mobile has no scan.
3. **Judge the rest** with [references/wcag-checklist.md](references/wcag-checklist.md) or [references/mobile-checklist.md](references/mobile-checklist.md): contrast the token table can't show (text over images, states, real component pairings), alt meaning, focus order and visibility, reading order, reflow, target size, errors and status messages, modals, live regions, route changes. Needs a render or device → "manual verification needed". Note which findings `axe-core` / `eslint-plugin-jsx-a11y` could automate when present.
4. **Report** per [references/report-template.md](references/report-template.md), by impact: screen reader, keyboard, visual, AAA. Run by the user → offer to save it (default `docs/a11y-audit-report.md`).
