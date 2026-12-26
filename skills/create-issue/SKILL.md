---
name: create-issue
description: Triages a bug or request and files it as a GitHub issue from the repo template.
argument-hint: [--title "<issue title>" | --description "<initial issue description>"]
allowed-tools: Bash AskUserQuestion
disable-model-invocation: true
---

# create-issue

An issue is only useful if someone else can act on it without asking the reporter again. First run `node <this skill's directory>/scripts/issue.mjs preflight`: it checks `gh` is installed and authenticated and finds the origin repo; fix what it reports before triaging. Gather what the project's issue template (`templates/issue_template.md`, else `.github/ISSUE_TEMPLATE.md`) needs, asking only for what's missing: expected behavior, current behavior, unambiguous steps to reproduce, context (impact, environment, versions), and an optional possible solution.

Write the body to a file and run `issue.mjs check <file>` until it reports no empty or missing sections. Show the filled template and apply the user's corrections before creating anything — the issue is visible to the team.

Then create it in the repo behind `git remote get-url origin` with `gh issue create --title "<title>" --body-file <file>` (a body file keeps the Markdown intact). On failure, say what failed and ask whether to retry.

Finish with the issue URL.
