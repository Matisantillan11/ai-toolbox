# frontend-craft skill

## Why
Frontend work done by agents tends to ship generic, template-looking UI ("AI slop"), happy-path-only screens and small trust gaps. tack's Dune reviewer already encodes a design-review standard, but only for rendered pages inside tack. The toolbox has no lens for UX, visual craft or generic design while proposing, building and verifying UI.

## Context
- Source: tack `apps/api/src/agent/skills.ts` (five lenses), `detector.ts` (deterministic `detect_issues`), `reviewer.ts` (surface modes, p0–p3 severities, 0–4 scores per lens).
- Already covered here: accessibility by `a11y-auditor` (`a11y-scan.mjs`, token contrast) and XSS sinks by `security-auditor` (`sink-scan.mjs`). They are reused, not duplicated.
- Workflow hooks: `skills/propose/SKILL.md`, `skills/apply/SKILL.md`, `skills/verify-task/SKILL.md`, `skills/orchestrate/SKILL.md`.

## Scope
A `frontend-craft` skill (SKILL.md, four lens references, `scripts/ui-scan.mjs`) and the lines in propose, apply, verify-task and orchestrate that call it for frontend or fullstack work.
**Out of scope:** a rendered-page reviewer, changes to a11y-auditor or security-auditor, changes to tack.

## Impact
Tier: medium
Stack: frontend
Adds one skill and edits four skill files; no public contract, data or dependency changes. Criticality low, reversibility low, observability medium (prompt behavior is only covered by evals).

## Acceptance criteria
- [ ] `skills/frontend-craft/` exists with SKILL.md, `references/{ux-critique,visual-craft,generic-tells,trust-resilience}.md`, `scripts/ui-scan.mjs` and `agents/openai.yaml`
- [ ] `ui-scan.mjs` reports each rule on a fixture, stays silent on a clean fixture, and exits 0 clean · 1 findings · 2 usage
- [ ] propose, apply, verify-task and orchestrate name `frontend-craft` for frontend or fullstack work
- [ ] verify-task maps frontend-craft severities to its issues: p0/p1 → Critical, p2 → Warning, p3 → Suggestion
- [ ] `node skills/verify-task/scripts/verify.mjs` passes, including the toolbox structural tests and the bench budget
