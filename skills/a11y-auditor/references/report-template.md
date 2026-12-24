# Report template


```
## A11y Audit Report

**Environment:** Web | Mobile (<platform>)
**Conformance Level:** A | AA | AAA
**Files / Components Reviewed:** <list>

### ❌ Violations
| WCAG | Level | Issue | Location | Fix |
|------|-------|-------|----------|-----|
| 1.1.1 | A | Missing alt on <img src="hero.png"> | Hero.tsx:14 | Add alt="..." or alt="" if decorative |

### ⚠️ Warnings (manual verification needed)
| WCAG | Level | Issue | Location | Notes |
|------|-------|-------|----------|-------|

### ✅ Passed
- <criterion and what was verified>

### Summary
- **Violations:** X
- **Warnings:** X
- **Passed:** X
- **Overall:** Fails / Passes Level <target>

### Recommended Next Steps
1. <highest priority fix>
```

Order violations by impact: screen-reader blockers, keyboard, visual/contrast, then AAA enhancements. If `axe-core`, `eslint-plugin-jsx-a11y`, or `@testing-library/jest-dom` is present, mark which violations are automatable vs. manual.

## Step 4 — Export

When run directly by the user, offer to save the report as Markdown (default `docs/a11y-audit-report.md`). As part of a change's final check, just return the report.
