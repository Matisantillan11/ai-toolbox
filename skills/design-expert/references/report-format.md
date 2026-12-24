# Final report format

```
## DESIGN.md <created | updated>

**Stack:** <styling approach> · <component/headless library> · <icon library> · <font loading>
**Tokens documented:** <n> colors · <n> typography roles · <n> radius steps · <n> components
**Validator:** <paste the final output of validate-design-md.mjs>

### Changes (update only)
- Stale → current: <section — old → new>
- Added: <section — what>
- Migrated: <section — from old structure>
- Preserved: <section — hand-written content kept>

### Not yet defined
- <sections left as _Not yet defined_ and why (no source found)>

### Conflicts resolved
- <e.g. "--radius in globals.css (0.75rem) overrides tailwind.config borderRadius.lg (0.5rem); priority 1 wins">

### Foundations drift
- <"stories/foundations.mdx matches DESIGN.md" | values that differ; DESIGN.md is the source of truth>
```

If no project instructions existed, add: `Run /init-project to give future scans stack context.`
