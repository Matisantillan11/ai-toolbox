---
name: frontend-craft
description: UX, visual-craft, anti-slop and trust standard for frontend work in propose, apply and verify, with a UI scan.
argument-hint: [paths...]
allowed-tools: Read Grep Glob Bash
---

# frontend-craft

UI a person uses quickly and confidently, that looks like this product and no other, and survives real data. Accessibility is `a11y-auditor`'s and XSS sinks `security-auditor`'s: run them alongside.

**First decide** the surface mode (Operate, Persuade, Read, Experience: `references/visual-craft.md`) and the primary task. Follow `DESIGN.md` and the existing components; a deliberate brand style is not a defect.

**Lenses**, read what the work needs: `references/{ux-critique,visual-craft,generic-tells,trust-resilience}.md`.

- **propose:** `design.md` names the surface mode, primary task, components reused or added, and each data region's loading, empty and error state; UI tasks ship those states.
- **apply:** `DESIGN.md` tokens, existing components, every state, copy specific to this product.
- **verify:** `node <this skill's directory>/scripts/ui-scan.mjs <changed UI files>` (0 clean · 1 findings · 2 usage). Quote it, confirm each finding, drop misfires with a reason, then read the diff through the lenses.

**Severity:** p0 blocks the task or exposes something · p1 major · p2 minor · p3 polish (keep few). In `verify-task`: p0/p1 Critical, p2 Warning, p3 Suggestion. Each finding: file:line, the problem in user terms, who it hurts, the fix. End with 0–4 per lens (ux, visual craft, specificity, trust) and the biggest opportunity.
