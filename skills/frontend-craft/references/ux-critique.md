# UX critique

Judge whether the person on this screen can do what they came to do, quickly and confidently. Name the primary task first (from the request, the route, the page title, the main action); weigh every finding by how much it gets in its way.

## Heuristics to walk

1. **Status:** the screen shows where you are (active nav, breadcrumbs, step indicators) and what is happening (loading, saved, failed). In code: every async action has a pending and a result state the user can see.
2. **Real-world language:** product words the user knows, not internal jargon, enum values, codes or raw IDs rendered as-is.
3. **Control and recovery:** cancel, undo, back. Destructive actions confirm or can be undone.
4. **Consistency:** the same action looks and works the same everywhere; reuse the existing component instead of a look-alike; keep platform conventions.
5. **Error prevention:** constraints visible before input (format hints, limits, required markers); dangerous buttons separated from safe ones.
6. **Recognition over recall:** options visible, not memorized; context carried between steps (don't make a form re-ask what the previous step knew).
7. **Efficiency:** the primary action is reachable fast; frequent actions have sensible defaults or shortcuts.
8. **Minimalism:** every element earns its place (see visual-craft for overload).
9. **Errors:** messages name the problem and the way out, in plain words, next to where it happened (not only a toast).
10. **Help:** guidance appears where the question arises, not in a distant help page.

## Cognitive load

Flag decision points with more than 4 equal-weight options, walls of same-weight elements with no clear primary, information the user must remember from elsewhere, and complexity shown before it is needed (missing progressive disclosure).

## Personas

Walk the primary task as the 2 personas the surface serves and note what concretely breaks:
- **Power user:** wants speed, bulk actions, dense data. Breaks on forced modals and extra clicks.
- **First-timer:** needs clear labels and visible next steps. Breaks on icon-only controls and jargon.
- **Assistive-tech user:** screen reader or keyboard only. Breaks on unnamed controls and focus traps (hand the details to `a11y-auditor`).
- **Stress tester:** long names, empty data, errors, double submits. Breaks on overflow and missing states.
- **Distracted mobile user:** one thumb, interrupted. Breaks on tiny targets and lost progress.

## Copy

Buttons name their action ("Save changes", not "OK" or "Submit"); headings say what the section does; empty states say why it is empty and what to do next; errors never blame the user. Flag vague, inflated or generic copy.

## Finding shape

The problem in the user's terms, why it hurts the primary task (which heuristic or persona), and a concrete fix. p0 only when the task can't be completed.
