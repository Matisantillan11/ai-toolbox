---
name: tech-debt-auditor
description: Audits tech debt against the project's own docs and general signals; writes a scored p0–p3 report to docs/tech-debt-audit.
argument-hint: [--offline]
allowed-tools: Read Grep Glob Write Bash
---

# tech-debt-auditor

Debt is what makes the next change slower or riskier, measured first against the project's own rules (`FOUNDATIONS`, `SECURITY`, `ACCESSIBILITY`, `SEO`, `DESIGN`, the `AGENTS.md` Stack). Read-only: the only file written is the report.

1. **Evidence:** `node <this skill's directory>/scripts/debt-scan.mjs [--offline]`, per app. No init-project docs: audit the general signals, report the gap as docs debt and recommend `init-project`.
2. **Confirm** each lead against the docs and the code; drop misfires with a reason; group repeats into one finding; add what no script sees (rules `FOUNDATIONS.md` states, duplication, wrong abstractions). Lenses, severity, effort and the findings format: `references/lenses.md`.
3. **Score:** write the findings JSON to a scratch file outside the repo, then `node <this skill's directory>/scripts/debt-score.mjs <file>`. It writes `docs/tech-debt-audit/result-<date>.md` with score, grade, risk, effort and the trend. Exit 2 lists invalid findings: fix them and rerun.

Report the file, score, risk, effort and the p0/p1 findings, and offer `propose` for them.
