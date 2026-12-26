#!/usr/bin/env node
// Deterministic part of unslop: which lines the change touched, and the noise a pattern can spot in them.
// The agent reads only the flagged lines and the diff; it decides what to remove.
// Usage: node unslop.mjs [--cwd <dir>] [--base-branch <branch>]
// Exit: 0 always (unslop never blocks a commit or PR) · 2 usage error or not a git repo.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE_NAMES = /^(?:[^/]+\/)?(main|master|develop|staging|release\/.+)$/;
const COMMENT = /^\s*(\/\/|#(?!!)|\/\*|\*(?!\*)|<!--|--\s)/;
const withoutStrings = (line) => line.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""');
const CHECKS = [
  ["debug", (line) => /\bconsole\.(log|debug)\(|\bdebugger\s*;|\bdbg!\(|\bvar_dump\(/.test(withoutStrings(line))],
  ["narration", (line) => COMMENT.test(line) && /\b(as requested|now (handles|supports|uses|returns)|previously|for simplicity|for now|i (decided|chose|added|changed)|we (decided|now)|instead of .+ because|cleaner|should be enough)\b/i.test(line)],
  ["commented-out code", (line) => COMMENT.test(line) && /^\s*(\/\/|#)\s*((const|let|var|return|import|export|function|def|await|if|for|while)\b|.*[;{]\s*$)/.test(line)],
];

const git = (cwd, args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf-8" });
  return r.status === 0 ? r.stdout.trim() : null;
};

/** The closest branch the work started from, as a merge-base; null means only uncommitted work is in scope. */
export function findBase(cwd, baseBranch) {
  const current = git(cwd, ["branch", "--show-current"]);
  if (!current || BASE_NAMES.test(current)) return null; // detached, or on a base branch: only uncommitted work
  const upstream = git(cwd, ["rev-parse", "--abbrev-ref", "@{upstream}"]);
  const refs = (git(cwd, ["for-each-ref", "--format=%(refname:short)", "refs/heads", "refs/remotes"]) ?? "").split("\n").filter(Boolean);
  const wanted = baseBranch ? (ref) => ref === baseBranch || ref.replace(/^[^/]+\//, "") === baseBranch : (ref) => BASE_NAMES.test(ref);
  const candidates = refs.filter((ref) => wanted(ref) && ref !== current && ref !== upstream);
  let best = null;
  for (const ref of candidates) {
    const count = Number(git(cwd, ["rev-list", "--count", `${ref}..HEAD`]));
    if (Number.isFinite(count) && (!best || count < best.count)) best = { ref, count };
  }
  return best && { ref: best.ref, mergeBase: git(cwd, ["merge-base", best.ref, "HEAD"]) };
}

/** Added lines per file: the diff from `rev` (committed and uncommitted) plus every line of untracked files. */
export function addedLines(cwd, rev) {
  const files = new Map();
  let file = null;
  let line = 0;
  for (const text of (git(cwd, ["diff", "-U0", "--no-color", "--no-ext-diff", rev]) ?? "").split("\n")) {
    if (text.startsWith("+++ ")) file = text === "+++ /dev/null" ? null : text.slice(6);
    else if (text.startsWith("@@")) line = Number(text.match(/\+(\d+)/)[1]);
    else if (file && text.startsWith("+")) (files.get(file) ?? files.set(file, []).get(file)).push([line++, text.slice(1)]);
  }
  for (const rel of (git(cwd, ["ls-files", "--others", "--exclude-standard"]) ?? "").split("\n").filter(Boolean)) {
    const abs = path.join(cwd, rel);
    const text = fs.statSync(abs).size < 1_000_000 ? fs.readFileSync(abs, "utf-8") : "\0";
    files.set(rel, text.includes("\0") ? [] : text.split("\n").map((t, i) => [i + 1, t])); // binary or huge: listed, not scanned
  }
  return files;
}

/** Lines worth a look: debug output, narrating comments, commented-out code, doc paths that don't exist. */
export function scan(cwd, files) {
  const findings = [];
  // A doc may name a path relative to another directory (another skill's `scripts/x.mjs`): any file ending in it counts.
  const known = (git(cwd, ["ls-files", "--cached", "--others", "--exclude-standard"]) ?? "").split("\n");
  const exists = (ref, rel) => fs.existsSync(path.join(cwd, ref)) || fs.existsSync(path.join(cwd, path.dirname(rel), ref)) || known.some((f) => f.endsWith(`/${ref.replace(/^\.\//, "")}`));
  for (const [rel, lines] of files) {
    const isDoc = /\.(md|mdx|txt|rst)$/i.test(rel);
    for (const [n, text] of lines) {
      if (isDoc) {
        for (const [, ref] of text.matchAll(/`([\w.-]*\/[\w./-]*\.\w+)`/g)) {
          if (!exists(ref, rel)) findings.push({ file: rel, line: n, kind: "missing path", text: ref });
        }
        continue;
      }
      for (const [kind, test] of CHECKS) if (test(text)) { findings.push({ file: rel, line: n, kind, text: text.trim() }); break; }
    }
  }
  return findings;
}

export function unslop(cwd, baseBranch) {
  const base = findBase(cwd, baseBranch);
  const files = addedLines(cwd, base?.mergeBase ?? "HEAD");
  return { base, files: [...files.keys()], findings: scan(cwd, files) };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const cwd = path.resolve(opt("--cwd") ?? process.cwd());
  if (args.some((a, i) => a.startsWith("--") && !["--cwd", "--base-branch"].includes(a) && !["--cwd", "--base-branch"].includes(args[i - 1])) || git(cwd, ["rev-parse", "--git-dir"]) === null) {
    process.stderr.write("Usage: node unslop.mjs [--cwd <dir>] [--base-branch <branch>] (inside a git repo)\n");
    process.exit(2);
  }
  const r = unslop(cwd, opt("--base-branch"));
  const scope = r.base ? `${r.base.ref} (merge-base ${r.base.mergeBase.slice(0, 7)})` : "uncommitted work only (no base branch found, or on a base branch)";
  const out = [`scope: ${scope} · ${r.files.length} files`, ...r.files.map((f) => `  ${f}`)];
  out.push(r.findings.length ? `flagged (${r.findings.length}):` : "flagged: none", ...r.findings.map((f) => `  ${f.file}:${f.line}  ${f.kind}  ${f.text}`));
  process.stdout.write(`${out.join("\n")}\n`);
}
