## Architecture
A lean `SKILL.md` (surface mode, primary task, which lens at which workflow step) with the lens detail in `references/`, read on demand, so the per-session cost stays a listing line. `ui-scan.mjs` is the source-code counterpart of Dune's `detect_issues`: it flags what code can decide, and the agent verifies each finding in context before acting on it.

## Data model / Interface contracts
`node ui-scan.mjs [paths...] [--json]` over `.html .jsx .tsx .vue .svelte .css`, skipping `node_modules`, `dist`, `build`, `.next`, `.git`. Finding: `{file, line, rule, lens, severity, message}`; lens is `generic`, `overload` or `trust`. Exit 0 no findings · 1 findings · 2 usage error or nothing to scan.

## Security & validation
The scan reads files only and never executes them. Trust rules (`target="_blank"` without `rel`, password inputs without `type="password"`) are hints for the client; the skill states that client constraints never replace server validation.

## Performance
N/A

## Rollback & rollout
Delete `skills/frontend-craft/` and revert the four skill lines; nothing persists.

## Testing strategy
`tests/skill-frontend-craft.test.mjs`: one fixture per rule with its expected line, one clean fixture, the exit codes, and `--json` shape. The structural suite covers front matter, referenced paths and the size budget; `bench.test.mjs` covers the token budget.
