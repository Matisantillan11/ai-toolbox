---
name: security-auditor
description: Security audit of a change: scripted secret and dependency scans, then diff review. Read-only.
argument-hint: [--base-branch <branch>]
allowed-tools: Read Grep Glob Bash
---

# security-auditor

Catch what an attacker could use before the change ships. Read-only: each finding gets a concrete fix. Scope: `git diff HEAD` plus untracked files, or `git diff <base>...HEAD` once committed. Rules in a project doc like `SECURITY.md` block.

1. **Scripts.** From the repo root run `node <this skill's directory>/scripts/secret-scan.mjs [--base <ref>]` , `node <this skill's directory>/scripts/dep-audit.mjs` and `node <this skill's directory>/scripts/sink-scan.mjs [--base <ref>]`; quote all three verbatim (secrets stay masked). Secret findings block until shown to be fakes (`file:line` and why). `dep-audit` exit 1 blocks; exit 2 means unchecked, a gap, never a pass.
2. **Review.** Each `sink-scan` candidate (eval, shell, raw HTML, string-built SQL, deserialization, weak crypto, CORS, TLS, path or URL from input) is a lead: decide whether untrusted input reaches it. Then review the diff for what no pattern sees, on paths reachable from outside (handlers, forms, CLI args, webhooks, queues, uploads): missing server-side authz or client-supplied roles and IDs; injection through wrappers the patterns miss; PII or secrets in responses, logs or errors; loosened CSRF. Several areas touched → use [references/owasp-checklist.md](references/owasp-checklist.md).
3. **Report:** script output; errors then warnings, each with `file:line`, impact and fix; what was checked and found safe; last line approve or request changes. Exploitable issues, missing authz, secrets, injection and vulnerable dependencies are errors; issues that depend on runtime context the diff can't prove are warnings.
