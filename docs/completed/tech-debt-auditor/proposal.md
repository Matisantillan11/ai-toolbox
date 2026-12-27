# tech-debt-auditor skill

## Why
There's no way to measure a project's tech debt over time. init-project now writes each project's own rules (FOUNDATIONS, SECURITY, ACCESSIBILITY, SEO, DESIGN, the AGENTS Stack table), and the toolbox has scanners for debt-shaped problems, but nothing combines them into a scored, comparable audit.

## Context
- Rules to audit against: the docs `skills/init-project/scripts/docs-plan.mjs` plans; their gaps from `docs-check.mjs` (including `stackDrift`).
- Evidence already scriptable: `a11y-scan.mjs`, `frontend-craft`'s `ui-scan.mjs`, `security-auditor`'s `sink-scan.mjs` / `secret-scan.mjs` / `dep-audit.mjs`, `nodejs-best-practices`' `versions.mjs`, `init-project`'s `detect.mjs` (workspace packages).
- Severity follows `frontend-craft`: p0–p3. Scoring precedent: `design-system-docs/scripts/storybook-audit.mjs`.

## Scope
A `tech-debt-auditor` skill: `debt-scan.mjs` (evidence), `debt-score.mjs` (score, risk, effort, report file, trend), lens references, Codex metadata, wiring.
**Out of scope:** fixing the debt; running inside verify-task; changing the sibling scanners.

## Impact
Tier: medium
Stack: backend
New skill and scripts, read-only on the audited code; writes only `docs/tech-debt-audit/result-YYYY-MM-DD.md`. `debt-scan.mjs` reads the npm registry for latest versions unless `--offline`.

## Acceptance criteria
- [ ] `debt-scan.mjs` reports markers, type escapes, oversized files, untested source files, majors behind latest, docs-check gaps, open questions and the sibling scanners' counts, per app in a monorepo
- [ ] `debt-score.mjs` gives score 0–100 (100 = no debt) with grade, risk (p0 → Critical, p1 → High, p2 → Medium, else Low) and effort total from S/M/L/XL findings
- [ ] The report is written to `docs/tech-debt-audit/result-YYYY-MM-DD.md` (`-2`, `-3` on the same day) with findings grouped p0–p3, each with file, rule, impact, fix and effort
- [ ] A second audit shows the score change and the new and resolved findings
- [ ] Invalid findings input (unknown severity, lens or effort, missing title) exits 2 and writes nothing
- [ ] `node skills/verify-task/scripts/verify.mjs` passes and the skill scores 100 in the bench
