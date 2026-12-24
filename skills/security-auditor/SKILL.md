---
name: security-auditor
description: Audits a change for security issues before the user commits — runs a secret scan and a dependency audit through scripts, then reviews the diff for what scripts cannot decide. Read-only. Use when a change touches auth, input handling, secrets, data exposure or dependencies.
argument-hint: [--base-branch <branch>]
allowed-tools: Read Grep Glob Bash
---

# security-auditor

Catch what an attacker could use before the change ships. Read-only: report, with a concrete remediation for each finding. Do not edit files.

**Scope:** the uncommitted working tree (`git diff HEAD` plus untracked files), or `git diff <base>...HEAD` when the work is already committed. If the project routes security-sensitive areas to a doc (e.g. `SECURITY.md`), its rules block.

## 1. Run the scripts first

Run both from the repo root (paths relative to this skill) and quote their output verbatim in the report:

```
node scripts/secret-scan.mjs [--base <ref>]
node scripts/dep-audit.mjs
```

- `secret-scan.mjs` — exit 0 clean, 1 findings, 2 usage or not a git repo. Detects cloud and SaaS tokens, private keys, JWTs, inline-credential connection strings, high-entropy credential assignments and tracked `.env*` files. Secrets are masked; do not print them in full.
- `dep-audit.mjs` — exit 0 no high/critical, 1 high/critical found, 2 unchecked. Picks the audit tool from the lockfile.

Verdict rules the scripts decide, not you:
- Secret findings are blocking until shown to be fakes; report any false positive with `file:line` and the reason.
- Exit 1 from `dep-audit` blocks. Exit 2 means the audit did not run: report it as a gap ("unchecked"), not as a pass.

## 2. Review what scripts cannot decide

Read the diff (`git diff HEAD`, plus untracked files) and focus on paths reachable from outside: handlers, forms, CLI args, webhooks, queues, uploads.

- Authorization: new mutations or private reads without server-side permission checks; client-supplied roles, user or tenant IDs.
- Injection paths: string-built SQL or shell, XSS sinks, template injection, path traversal.
- Unsafe deserialization and `eval`-like calls on untrusted data.
- SSRF: user-controlled URLs fetched server-side.
- Crypto misuse: weak hashing for credentials, non-CSPRNG tokens, home-made crypto.
- Data exposure: PII or secrets in responses, logs, errors; debug mode on production paths; loosened CSRF/CORS.

Load [references/owasp-checklist.md](references/owasp-checklist.md) when the diff touches several of these areas or you need concrete patterns to look for. Skip it for narrow changes.

## 3. Report

Severity: exploitable issues, missing authorization, secrets, injection and vulnerable dependencies block. Issues that depend on runtime context the diff cannot prove are warnings.

Format:
1. Script output, verbatim.
2. Errors, then warnings, each with `file:line`, impact and a concrete remediation.
3. What you checked and found safe.
4. Final line: approve or request changes.
