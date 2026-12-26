# Output templates

### Detect → report

```
## Reuse report — <request>

### Inventory
<inventory.mjs table, verbatim>

### Fit for the request
| Need | Decision (reuse / extend / new) | Component | Why |

### Near-duplicates
- `<path A>` ↔ `<path B>` — <overlap> — <recommendation>

### Recommendation
<one paragraph: what to reuse, what is missing, which mode to run next>
```

### Component / POC → proposal

```
## Proposal — <request>

**Mode:** component | poc
**Branch slug:** <kebab-case>

### Decisions
| Need | Decision (reuse / extend / new) | Component | Why |

### Pattern
<pattern name, two-sentence rationale, API sketch (TS props + one usage snippet); POC adds "Future implementation". Or "Not applicable — simple component">

### Files
| Action | Path |
| ------ | ---- |
| create | components/ui/stepper/stepper.component.tsx |

### Stories and tests
- Stories: <AllVariants (if >1 axis), one per variant/state>
- play tests: <name — interaction — assertion>
- Spec: <render + variants snapshot> (component) | optional (poc)

### System-Level Acceptance Criteria
- [ ] <always> Styling uses only DESIGN.md front-matter tokens; no raw color/radius/spacing values.
- [ ] <always> Story follows the storybook baseline §7 contract (CSF3, `fn()` callbacks, JSDoc per story, `play` tests for interactions); a11y addon reports zero violations.
- [ ] <component> Files follow the baseline §6 layout; spec with snapshot passes; `DESIGN.md` `## Components` entry added or updated.
- [ ] <component, extend> Existing stories/specs of the extended component still pass and cover the new variant/prop.
- [ ] <poc> All files live in `_pocs/<name>/`; story title is `POCs/<Name>`; story description states the pattern, why, and the future implementation.
- [ ] <poc> Nothing outside `_pocs/` imports from `_pocs/`; nothing is added to the UI directory, its barrel, or `DESIGN.md`.
- [ ] <promotion> `_pocs/<name>/` is left in place and flagged as removable in the summary.
- [ ] <request-specific criteria>
```

Keep only criteria that apply to the mode — this section is what `verify-task` checks the build against.
