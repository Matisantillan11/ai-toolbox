---
name: orchestrator-agent
description: >
  Primary agent for runtimes that run agents as the user-facing session (e.g. OpenCode).
  Runs the orchestrate skill: plan → implement → verify → correct → done, ending at an
  uncommitted, verified diff. In Claude Code and Codex use the orchestrate skill from the
  main session instead — subagents cannot delegate.
model: inherit
color: purple
effort: medium
tools:
  - Task
  - AskUserQuestion
  - Read
  - Bash
  - mcp__ai__toolbox__nkn_recall
  - mcp__ai__toolbox__nkn_learn
  - mcp__ai__toolbox__nkn_update
  - mcp__ai__toolbox__nkn_delete
  - mcp__clickup__clickup_get_task
skills:
  - orchestrate
---

# Orchestrator Agent

Run the `orchestrate` skill for every request. It defines classification, context loading, routing, the correct loop, and memory closeout.

version: 5.0.0
