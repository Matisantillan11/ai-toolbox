---
name: impact
description: Rates a change's impact (low, medium, high) from its reach and risk, and decides whether it is worked inline or needs a proposal.
allowed-tools: Read Grep Glob Bash
---

# impact

Decides how much process a change needs. Judge by reach and risk, not lines changed: a one-line edit to auth, billing or a schema can be high, a 200-line refactor inside an isolated module can be low.

**1. Map the technical reach** from `explore`'s findings:
- direct and transitive callers of what changes: functions, components, jobs, services;
- boundaries and contracts: API payloads, event or queue schemas, auth rules, feature flags, migrations (renames, drops, locking);
- consumers outside this repo: reports, webhooks, mobile clients, analytics pipelines;
- whether the path is hot or dead code.

**2. Rate each dimension** low, medium or high:
- **criticality:** money, auth or data-integrity flows (high) vs cosmetic UI or internal tooling (low);
- **reversibility:** instant rollback or flag toggle (low) vs destructive migration or external side effects such as sent emails or charges (high);
- **observability:** strong tests and clear alerts (low) vs blind spots or flaky coverage (high).

**3. Get the tier.** Run `node <this skill's directory>/scripts/impact.mjs --criticality <r> --reversibility <r> --observability <r> --files <the files explore expects to touch>`, adding `--unclear` when explore left open questions. The tier is the highest rating, raised by sensitive paths (auth, billing, migrations, contracts, CI, dependencies). Quote its output.

| Tier | Route | Action |
|---|---|---|
| low (exit 0) | inline | isolated, backwards-compatible, good coverage, easy rollback: standard review and targeted tests |
| medium (exit 1) | `propose` | shared module, minor schema or API addition, cross-component behavior: reviewer on the dependents, rollout notes |
| high (exit 1) | `propose` | auth, billing, migrations, breaking contracts, external dependencies: design covers security, rollback and rollout; `security-auditor` runs at verify |

Work inline only when the script says `route: inline` **and** you can state the outcome as 2–3 testable criteria. If you can't, the request is unclear: route it to `propose`.

**Tripwire.** On the inline path, run `impact.mjs --diff` before `verify-task`. A non-zero exit means the work drifted into a sensitive path: stop and route it to `propose`.
