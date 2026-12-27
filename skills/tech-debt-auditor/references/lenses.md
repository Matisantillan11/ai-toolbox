# Lenses, severity and effort

A finding is debt only when it makes a future change slower, riskier or harder to understand. Measure against the project's own docs first: a rule `FOUNDATIONS.md` states and the code breaks is debt; a style the docs don't ask for is not. Cite the rule (`FOUNDATIONS.md › File naming`) in `rule`.

## Lenses

| Lens | Audit against | Leads from `debt-scan.mjs` | What only reading finds |
|---|---|---|---|
| `architecture` | `FOUNDATIONS.md` architecture, placement, dependency direction, module structure | — | files in the wrong place, imports against the stated direction, a sibling feature's private folder imported, business logic in entry files |
| `code-health` | `FOUNDATIONS.md` principles and naming | markers, type escapes, files over 400 lines | duplicated logic, dead code, single-use abstractions, functions doing several jobs, naming that breaks the stated convention |
| `testing` | `FOUNDATIONS.md` testing bar | source files with no spec/test | critical paths (auth, money, data writes) without a behavior spec, tests that assert mocks instead of behavior |
| `dependencies` | `AGENTS.md` Stack, the best-practices version notes | majors behind latest, stack drift in docs gaps | deprecated APIs still used for the installed version (e.g. sync request APIs on Next 15+), two libraries doing one job |
| `security` | `SECURITY.md` | sink-scan, secret-scan counts | endpoints missing authenticate → authorize → validate → DTO, raw errors returned, secrets in client env vars |
| `frontend` | `ACCESSIBILITY.md`, `SEO.md`, `DESIGN.md` | a11y-scan, ui-scan counts | pages without metadata, hard-coded colors instead of tokens, components duplicating the design system, missing loading/error states |
| `docs` | the init-project docs | docs-check gaps, `FOUNDATIONS.md` open questions | docs that contradict the code |

A lead is evidence, not a finding: a "secret" in a spec fixture, a repository that `FOUNDATIONS.md` says is mocked by design, or an `eslint-disable` with a justified reason are dropped, with the reason in your report.

## Severity

- **p0 — blocks or endangers:** a security gap (exposed secret, unauthenticated endpoint), a dependency with a known critical advisory, a broken build or contract.
- **p1 — major:** a broken architecture rule spread across features, critical paths untested, a framework major behind with deprecated APIs in use.
- **p2 — minor:** a local rule break, an oversized file, a missing spec on a non-critical path, a stale TODO.
- **p3 — polish:** naming, small inconsistencies. Keep p3 few: a long tail buries what matters.

Group repeats into one finding on the most representative file and say how many places share it in `impact`.

## Effort

Size the fix, not the finding: **S** under 1 h · **M** half a day · **L** 1–3 days · **XL** more than 3 days (split it in the fix when you can).

## Findings format

The JSON `debt-score.mjs` reads (`apps` only in a monorepo, so clean apps score 100 too):

```json
{
  "project": "acme",
  "apps": ["apps/api", "apps/web"],
  "findings": [
    {
      "severity": "p1",
      "lens": "testing",
      "title": "Billing writes have no behavior spec",
      "app": "apps/api",
      "file": "src/billing/charge.ts",
      "rule": "FOUNDATIONS.md › Testing: every procedure ships with a spec",
      "impact": "A regression in charges ships unnoticed; 3 procedures share it.",
      "fix": "Add charge.spec.ts covering success, declined card and double submit.",
      "effort": "M"
    }
  ]
}
```
