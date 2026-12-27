---
name: explore
description: Read-only context gathering before a change: code first, then specs, completed changes and memory. Writes nothing.
allowed-tools: Read Grep Glob Bash mcp__ai__toolbox__nkn_recall
---

# explore

Learn what the user is really asking for, and what it touches, before anything is decided. It generates nothing by default: its findings feed `impact` and `propose`.

**Sources, in order of trust.** Code is the primary source of truth, because a spec can be out of date:
1. **Code:** the files, symbols and tests the request touches, and who calls them (codegraph when the project has an index, else Grep).
2. **Living specs:** `docs/specs/<capability>/spec.md` for the requirements in force.
3. **History:** `docs/completed/<name>/` for related past changes, `docs/changes/` for work in flight that may overlap, and `nkn_recall` (`project`: the repo name) for conventions.
4. **The request:** the issue (`gh issue view <n> --comments`) or the user's words.

When a spec and the code disagree, say so and trust the code.

**Report** in a few lines:
- what is being asked, in your own words;
- the files and symbols it touches (path:line) and who depends on them;
- related specs, past changes and overlapping open changes;
- **open questions:** anything the request leaves undecided. Any open question makes the work at least medium impact.
