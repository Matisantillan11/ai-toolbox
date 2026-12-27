---
name: frontend-craft
description: UX and visual-craft standard for frontend work (propose, apply, verify): primary task, hierarchy, states, generic "AI slop" tells and trust gaps, with a deterministic UI scan.
argument-hint: [paths...]
allowed-tools: Read Grep Glob Bash
---

# frontend-craft

Frontend code that a person can use quickly and confidently, that looks like this product and no other, and that survives real data. Adapted from tack's Dune design reviewer, for source code instead of a rendered page. Accessibility belongs to `a11y-auditor` and XSS sinks to `security-auditor`: run them alongside, never instead.

**Start every use with two decisions:**
- **Surface mode** sets the bar. *Operate* (app UI, dashboards, settings): familiarity is a feature, strangeness is a defect. *Persuade* (landing, pricing): one point of view and one clear action; blandness is a defect. *Read* (docs, articles): comprehension, measure and rhythm. *Experience* (portfolios, galleries): the work leads, chrome recedes.
- **Primary task:** what the person on this screen came to do. Every choice and finding is weighed by how much it helps or gets in its way.

Ground both in the project: `DESIGN.md` is the scale and palette, the existing components are the vocabulary (`component-scout` maps them). Follow them; a deliberate brand style is not a defect.

**The lenses**, read the ones the work needs:
- [references/ux-critique.md](references/ux-critique.md): heuristics, cognitive load, personas, UX copy.
- [references/visual-craft.md](references/visual-craft.md): hierarchy, spacing and type scale, color, depth, states, what to remove.
- [references/generic-tells.md](references/generic-tells.md): template scaffolds, surface habits and boilerplate copy that make a screen interchangeable.
- [references/trust-resilience.md](references/trust-resilience.md): exposure, unsafe links and forms, destructive actions, overflow, empty, loading and error states, double submit.

**In the workflow:**
- **propose** (stack frontend or fullstack): `design.md` names the surface mode, the primary task, the components reused or added, and the loading, empty and error state of every data region. Each UI task in `tasks.md` ships its states in the same slice.
- **apply:** build from `DESIGN.md` tokens and existing components; every state designed, not only the happy path; copy specific to this product.
- **verify:** run `node <this skill's directory>/scripts/ui-scan.mjs <changed UI files>` (0 clean · 1 findings · 2 usage). It flags generic tells, type and color overload (pixel values `DESIGN.md` declares count as the scale) and trust gaps. Quote it; confirm each finding in context and drop misfires with a reason. Then read the diff through the lenses for what a script can't decide.

**Severity:** p0 blocks the primary task or exposes something dangerous · p1 major · p2 minor with a workaround · p3 polish. In `verify-task`: p0/p1 → Critical, p2 → Warning, p3 → Suggestion. Keep p3 few: a long tail buries what matters.

**Report** each finding as file:line, the problem in the user's terms, who it hurts (heuristic, persona or lens) and the concrete fix ("remove X", "merge X into Y", the token to use). End with a 0–4 score per lens (ux, visual craft, specificity, trust; 4 excellent, 0 broken), the single biggest opportunity, and up to three strengths worth keeping.
