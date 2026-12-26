---
name: component-scout
description: Before UI work, inventories components and POCs and decides reuse, extend or new. Read-only.
argument-hint: [--mode component|poc|detect] "<request>"
allowed-tools: Glob Read Grep Bash
---

# component-scout

A duplicate component is cheap to write and expensive to live with, so decide reuse before any UI code. Read-only.

1. **Context.** Read `AGENTS.md` (UI dir, alias, tests), `DESIGN.md` (tokens, `## Components`, Do's and Don'ts) and any foundations doc. `DESIGN.md` missing or without front matter → say so, recommend `design-expert`, continue from source.
2. **Inventory.** Run `node <this skill's directory>/scripts/inventory.mjs` (`--dir` if the UI dir isn't `components/ui`). Quote its table; don't rebuild it by hand.
3. **Mode.** `poc` (prototype, spike, explore), `detect` (what can I reuse, find duplicates — no build), else `component`. `--mode` wins; on conflict ask whether it lives in the design system or `_pocs/`.
4. **Decide.** Per UI need: reuse > extend > new, with the path and why. New only when no variant, prop or sub-part fits. Near-duplicates: start from the script's native-element list (raw `<button>` etc. where a component exists), then add the ones only you can see (overlapping props or visuals), with both paths.
5. **Pattern.** For `poc`, or a complex `component`, pick one from `references/patterns.md`.
6. **Output.** Fill the template in `references/output.md`: report (detect) or proposal (component / poc) with acceptance criteria the user approves.

Tokens only from `DESIGN.md` front matter. POCs never touch the UI dir, its barrel or `DESIGN.md`.
