---
name: sync
description: Archives a verified change: applies its delta specs to docs/specs and moves docs/changes/<name>/ to docs/completed/<name>/.
argument-hint: <change-name>
allowed-tools: Read Bash
---

# sync

Once `verify-task` passes and finds the change archive-ready, sync makes its deltas the new living specs and keeps the change for future reference. The spec updates land in the same diff as the code, so they're reviewed together.

Run `node <this skill's directory>/scripts/sync.mjs <name> --dry-run`, then without `--dry-run`. For each `specs/<capability>/spec.md` delta it:
- appends the **ADDED** requirements to `docs/specs/<capability>/spec.md`, creating the file if needed;
- replaces each **MODIFIED** requirement by name;
- deletes each **REMOVED** requirement by name;
- then moves the folder to `docs/completed/<name>/`.

It is all or nothing: open tasks, a MODIFIED or REMOVED requirement missing from the living spec, an ADDED one already there, or an existing `docs/completed/<name>/` refuse the sync and write nothing. Quote the refusal. A missing requirement means the delta and the living spec drifted: fix the delta with the user, never edit the living spec by hand to make it pass.

Report the specs written and the folder moved.
