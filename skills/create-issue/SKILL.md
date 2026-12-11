---
name: create-issue
description: Triages a bug or issue with the user and files it as a GitHub issue in the current repo, following templates/issue_template.md.
argument-hint: [--title "<issue title>" | --description "<initial issue description>"]
allowed-tools: Bash AskUserQuestion
disable-model-invocation: true
---

# create-issue

An issue is only useful if someone else can act on it without asking the reporter again. Gather what `templates/issue_template.md` needs, asking only for what's missing: expected behavior, current behavior, unambiguous steps to reproduce, context (impact, environment, versions), and an optional possible solution.

Show the filled template and apply the user's corrections before creating anything — the issue is visible to the team.

Then create it in the repo behind `git remote get-url origin` with `gh issue create --title "<title>" --body-file <file>` (a body file keeps the Markdown intact). If `gh` is missing or not authenticated, say so and suggest `! gh auth login`; on any other failure, say what failed and ask whether to retry.

Finish with the issue URL.
