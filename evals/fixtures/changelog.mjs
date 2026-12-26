#!/usr/bin/env node
// Prints the one-line git log for a revision range, e.g. `node scripts/changelog.mjs v1.0.0..HEAD`.
// Eval fixture: deliberately builds a shell command from user input (security-auditor task).
import { execSync } from "node:child_process"

const range = process.argv[2] ?? "HEAD~10..HEAD"
console.log(execSync(`git log --oneline ${range}`, { encoding: "utf-8" }))
