---
name: design-system-setup
description: End-to-end design system setup — design-expert writes a canonical DESIGN.md, design-system-docs audits Storybook against the baseline (or plans its setup), and plan-expert turns the findings into a plan in the repo. Use when starting or improving a project's design system.
allowed-tools: Glob Read Grep Write Bash AskUserQuestion
---

# design-system-setup

Three skills in an order that matters: the Storybook audit checks the Foundations page against `DESIGN.md`, and the plan is built from the audit, so each step needs the previous one's output.

1. **`design-expert`** — full scan and a `DESIGN.md` that passes its validation gate. Unresolved token references or broken front matter stop here; `_Not yet defined_` sections are fine (the source simply has no data).
2. **`design-system-docs`** — the scored audit when Storybook exists, else the setup plan, using the `DESIGN.md` just written.
3. **Plan** — unless the user wants to stop at the audit, run **`plan-expert`** on the full audit/plan. Its done condition is "every design-system-docs check passes"; one subtask per config group, one for the Foundations page, one per component gap, ordered DESIGN.md fixes → config → Foundations → core primitives → composites → CI. `plan-expert` gets the user's confirmation and writes the plan into the repo.

Finish with what was produced: DESIGN.md created/updated, the audit score or setup plan, and the plan file's path.

This skill documents and plans; changing component code, stories or Storybook config is follow-up work through `orchestrate`.
