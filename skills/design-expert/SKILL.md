---
name: design-expert
description: Scan the current project for every confirmed design decision (color tokens, typography roles, radius, spacing, elevation, component styling, dark mode) and write or update a root DESIGN.md in the canonical two-layer format — YAML token front matter plus a fixed-order Markdown body that references tokens as {group.key}. Use when starting UI work on an unfamiliar codebase, documenting an existing design system, or when DESIGN.md has drifted from source.
allowed-tools: Glob Read Grep Write Bash AskUserQuestion
---

# design-expert

Produce a `DESIGN.md` an agent can follow to write UI indistinguishable from the product. The format is fixed by [`references/design-md-template.md`](references/design-md-template.md); read it before writing, and use no alternative structure.

## Rules

1. **Confirmed or absent.** Every value traces to a file you read. Not in source: omit the key (front matter) or write `_Not yet defined_` (body).
2. **Label extrapolation.** Derived values get `(extrapolated)` in the body and stay out of front matter.
3. **Front matter is the contract.** The body references tokens as `{colors.primary}`, `{rounded.md}`, `{typography.body}`; a raw value may sit beside its token but does not replace or contradict it.
4. **Role names, not appearance:** `primary`, `muted-foreground`, `heading-1`, not `black` or `gray-500`.
5. **Foreground pairs:** every text-bearing fill or surface has `<name>-foreground`, or the body says why not.
6. **State absences** ("No confirmed warning/success/info colors", "Shadow-free system", "No dark mode").
7. **Imperative Do's and Don'ts** tied to tokens; no "consider" or "try to".

## Step 1 - Context

1. Read project instructions (`AGENTS.md`, else `CLAUDE.md`); note styling approach and component library.
2. If `DESIGN.md` exists, read it fully as `EXISTING_DESIGN_MD`. It informs Step 3 (drift, hand-written context); the full scan still runs.
3. Read any Storybook foundations page (`stories/foundations.mdx`, `**/*oundations*.mdx`, `**/*okens*.mdx`) for drift reporting.

## Step 2 - Discover and extract

Follow [`references/discovery-and-extraction.md`](references/discovery-and-extraction.md): source priority, what to read, and the `TOKEN | VALUE | SOURCE_FILE:LINE` table.

## Step 3 - Write `DESIGN.md`

Follow the template exactly: front matter keys, section order, headings.

- **New file:** fill every section; use `_Not yet defined_` for unconfirmed subsections and keep every section.
- **Existing file:** classify each difference (stale, missing, incomplete, new, hand-written, off-format) per the reference, then overwrite the whole file.

## Step 4 - Validate

Run the validator on the file you wrote, using this skill's directory:

```
node <this skill's directory>/scripts/validate-design-md.mjs <path to DESIGN.md>
```

Exit 0 means valid (warnings allowed), 1 means errors, 2 means a usage problem or a missing file. It checks front matter, required groups, token value formats, section order, `{group.key}` resolution, duplicate keys, Do/Don't shape and hedge words, and warns on unused tokens and missing `-foreground` pairs.

Fix every error, rerun, and repeat until it exits 0. Read each warning: remove an unused token if it is not confirmed, or add the missing pair or the body note explaining why. Quote the final output verbatim in the report.

The script does not judge these; check them yourself before reporting:

- Names describe roles, not appearance.
- Every decision was confirmed by the user or traced to source; ask with `AskUserQuestion` when source is ambiguous.
- Body raw values match their front matter tokens.
- Do's and Don'ts are specific to this product, not generic advice.

## Step 5 - Report

Use [`references/report-format.md`](references/report-format.md).
