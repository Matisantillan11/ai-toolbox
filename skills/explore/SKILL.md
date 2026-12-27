---
name: explore
description: Read-only context before a change: code first, then specs, past changes and memory. Writes nothing.
allowed-tools: Read Grep Glob Bash mcp__ai__toolbox__nkn_recall
---

# explore

Learn what is really asked and what it touches before anything is decided. It writes nothing; its findings feed `impact` and `propose`.

**Look up** with `node <this skill's directory>/scripts/related.mjs <key terms>`: the living specs (`docs/specs/`), open changes that may overlap, completed changes, and the code files that mention them. Then read, in order of trust:
1. **Code**, the source of truth: the files and symbols it touches and who calls them (codegraph when indexed, else Grep).
2. **Living specs** for the requirements in force; when one disagrees with the code, say so and trust the code.
3. **History:** related completed changes and `nkn_recall` (`project`: the repo name).
4. **The request:** the issue (`gh issue view <n> --comments`) or the user's words.

**Report** in a few lines: the ask in your own words; files and symbols touched (path:line) and who depends on them; related specs and changes, flagging overlapping open ones; **open questions**. Any open question makes the work at least medium impact.
