## Architecture
1. `debt-scan.mjs` collects evidence per scope (the root, or each workspace package from `detect.mjs`): markers, type escapes, oversized files, untested files, deps behind latest, docs gaps, open questions, sibling scanner counts.
2. The agent confirms each lead against the project's docs, groups repeats into one finding, adds what no script sees, and writes the findings as JSON (scratch file, never committed).
3. `debt-score.mjs` validates the findings, scores them and renders the report. The findings are embedded at the end of the report in a `<!-- debt-data … -->` comment, so the next audit computes the trend from it without parsing prose.

## Data model / Interface contracts
- Finding: `{severity: p0|p1|p2|p3, lens, title, file?, rule?, impact, fix, effort: S|M|L|XL, app?}`; lens in architecture · code-health · testing · dependencies · security · frontend · docs.
- Score: `max(0, 100 − Σ weight)`, weights p0 15 · p1 6 · p2 2 · p3 0.5, per app; overall = the average of the apps. Grade A ≥ 90 · B ≥ 75 · C ≥ 60 · D ≥ 40 · F.
- Effort hours: S 0.5–1 · M 2–4 · L 8–24 · XL 24–40; the total is reported in days of 8 hours.
- Finding identity for the trend: `lens + title + file`.
- `debt-score.mjs <findings.json> [--cwd] [--date] [--dry-run]`: exit 0 written · 2 invalid input.

## Security & validation
Findings JSON is validated (enums, required fields) before anything is written. The scan never reads `.env`; secret-scan findings are reported by location and rule, never by value.

## Performance
The scan uses `git ls-files` for the file list and caps listed locations at 20 per signal.

## Rollback & rollout
Delete the skill; reports live in user projects.

## Testing strategy
Fixture repos for the scan signals (single app and monorepo, `--offline`); `debt-score.mjs` for the formula, risk, effort, file naming on a repeated date, the trend against an earlier report, and invalid input.
