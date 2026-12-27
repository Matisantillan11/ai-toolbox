# Change folder format

`scripts/change.mjs check <name>` enforces this. Paths are relative to the project root; `--dir` moves `docs/`.

```
docs/changes/<kebab-case-name>/
├── proposal.md
├── design.md
├── tasks.md                    # tasks/*.md may hold more task files
└── specs/<capability>/spec.md  # one delta per capability the change touches
```

Write them in this order: each one builds on the previous.

## proposal.md

```markdown
# <Change title>

## Why
The problem and who has it, in a few lines.

## Context
What explore found: the code, specs and past changes this builds on (path:line), so a later session doesn't explore again.

## Scope
What changes. **Out of scope:** what doesn't.

## Impact
Tier: low | medium | high
Stack: fullstack | backend | frontend
Callers, contracts and consumers it reaches; the rubric ratings and why.

## Acceptance criteria
- [ ] Each one checkable by reading code or running a command, with a number where it matters.
```

## design.md

Every section is present; write `N/A` when one doesn't apply. A **high** tier can't leave *Security & validation* or *Rollback & rollout* as N/A.

```markdown
## Architecture          components, data flow, system design when the change needs one
## Data model / Interface contracts
## Security & validation trust boundaries, auth, input validation
## Performance           budgets with numbers, or N/A
## Rollback & rollout    feature flag, migration order, how to undo
## Testing strategy      which tests prove which criteria
```

## specs/<capability>/spec.md (delta)

Only the changes, never a copy of the living spec at `docs/specs/<capability>/spec.md`. Requirements are matched by name, so MODIFIED and REMOVED use the exact name in the living spec. ADDED and MODIFIED requirements carry at least one scenario; MODIFIED repeats the whole requirement as it should read.

```markdown
## ADDED Requirements
### Requirement: CSV export
Admins export the sessions table as CSV.

#### Scenario: Export the current page
- WHEN an admin clicks Export
- THEN a CSV with the visible rows downloads within 2 s

## MODIFIED Requirements
### Requirement: Paging
...

## REMOVED Requirements
### Requirement: Sorting
Reason: replaced by filters.
```

## tasks.md

Vertical slices: each task ships one thin piece through every layer it needs (UI, API, data, tests, docs) and leaves the code production-ready, never "all models first, then all endpoints". Number them and keep them in dependency order.

```markdown
## 1. Export the current page
- [ ] 1.1 CSV builder with tests for quoting and formula escaping
- [ ] 1.2 Export button wired to the builder, with a component test
```

`apply` checks off `- [ ]` → `- [x]` at the file and line `change.mjs tasks <name>` reports.
