# tech-debt-audit

## Requirements

### Requirement: Scored tech-debt audit
tech-debt-auditor audits a codebase against the project's own docs and general signals, and writes a scored report.

#### Scenario: First audit
- WHEN the audit runs on a project on 2026-12-27
- THEN docs/tech-debt-audit/result-2026-12-27.md holds the score 0–100, the grade, the risk level, the effort total and the findings grouped p0 to p3

#### Scenario: Audit again
- WHEN an earlier result exists
- THEN the new report shows the score change and lists the new and resolved findings

#### Scenario: Invalid findings
- WHEN a finding has severity p4
- THEN debt-score.mjs exits 2 and writes no file
