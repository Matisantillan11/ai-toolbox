# Accessibility — agent guide

**Read when** the change touches any UI: markup, components, forms, focus, motion, color, or a story.
**Target:** WCAG 2.2 AA. A change with new accessibility violations is not done.

## Rules

### Structure

- Use the native element: actions are `<button>`, navigation is a link. Never `<div onClick>`.
- Each page has one `<main>` and one `<h1>`; heading levels never skip.
- A layout that renders navigation before `<main>` renders a "Skip to content" link as its first focusable element.
- Keep `<html lang>` in {{the root layout}}.

### Keyboard & focus

- Every interactive element works with the keyboard alone; never a positive `tabIndex`.
- Never remove focus styles without a visible replacement (`outline-none` only with a `focus-visible:` style).
- Dialogs, popovers, selects, comboboxes and tooltips come from {{the design-system components}}, which handle focus trap, `Esc` and focus restore. Never hand-roll an overlay.
- Clickable targets are at least 24×24px.

### Names & labels

- Every form control has a visible label linked by `htmlFor`/`id`; a placeholder is not a label.
- A field error is text linked to its control (`aria-invalid` + `aria-describedby`).
- Icon-only buttons have `aria-label`; icons next to text are `aria-hidden`.
- Every dialog renders a title (visually hidden if the design shows none).
- Meaningful images describe their content in `alt`; decorative ones use `alt=""`.
- Link text names the destination ("View order #123", not "Click here").
- Async results the user must notice are announced: {{the toast component, or `role="status"` / `role="alert"`}}.

### Visual & motion

- Text contrast ≥ 4.5:1 (≥ 3:1 for large text, icons, borders, focus rings), using `DESIGN.md` tokens in every theme.
- Color never carries meaning alone; add text or an icon.
- Animations are disabled or reduced under `prefers-reduced-motion`.
- Layout works at 320px width with no horizontal scroll.

### Tests

- Specs query by role and accessible name (`getByRole("button", { name: "Save" })`); not finding an element by role is itself an accessibility bug.
- {{Automated checks the project runs: eslint-plugin-jsx-a11y, axe in stories or tests}}.

## Stop and ask

- A violation you can't fix without changing a design token or the visual design.
- You believe an automated rule is a false positive: don't disable it on your own.
- The design asks for something that breaks a rule above (no visible label, color-only state, a custom overlay).

## Verify before done

```bash
{{lint and test commands that run the accessibility checks}}
```

Run the toolbox's `a11y-auditor` on the changed UI, and state in your summary that you did a keyboard-only pass (Tab, Shift+Tab, Enter/Space, Esc), or that you couldn't.
