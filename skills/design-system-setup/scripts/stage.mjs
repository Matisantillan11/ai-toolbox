#!/usr/bin/env node
// Deterministic stage detection for the design-system pipeline: which step to run next, from the
// sibling skills' own scripts (design-expert's validator, design-system-docs' audit) and the open changes.
// Usage: node stage.mjs [--cwd <dir>] [--json]
// Exit: 0 printed · 2 sibling skills missing.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKILLS = fileURLToPath(new URL("../../", import.meta.url));
const VALIDATOR = path.join(SKILLS, "design-expert/scripts/validate-design-md.mjs");
const AUDIT = path.join(SKILLS, "design-system-docs/scripts/storybook-audit.mjs");

const node = (script, args, cwd) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf-8" });

/** @param {string} root */
export function stage(root) {
  const designMd = path.join(root, "DESIGN.md");
  const design = fs.existsSync(designMd) ? (node(VALIDATOR, [designMd], root).status === 0 ? "valid" : "invalid") : "missing";
  let storybook = "unknown";
  let score = null;
  const audit = node(AUDIT, ["--json"], root);
  if (audit.status !== 2) {
    try {
      const r = JSON.parse(audit.stdout);
      storybook = r.storybook;
      score = `${r.score}/${r.max}`;
    } catch { /* unparsable audit output: leave storybook unknown */ }
  }
  const changesDir = path.join(root, "docs/changes");
  const plan = fs.existsSync(changesDir) ? fs.readdirSync(changesDir).filter((f) => /design-system|storybook/.test(f)).sort().pop() : undefined;
  const next = design !== "valid" ? "design-expert" : audit.status === 0 ? "done" : "design-system-docs";
  return { design, storybook, score, auditPassed: audit.status === 0, plan: plan ? `docs/changes/${plan}` : null, next };
}

/** @param {ReturnType<typeof stage>} s */
export function formatReport(s) {
  const nextLine = {
    "design-expert": `next: design-expert (DESIGN.md ${s.design}; the audit needs a valid one)`,
    "design-system-docs": `next: design-system-docs, then propose${s.plan ? ` (update ${s.plan})` : ""}`,
    done: "next: nothing, every design-system-docs check passes",
  }[s.next];
  return [`DESIGN.md: ${s.design} · Storybook: ${s.storybook}${s.score ? ` (score ${s.score})` : ""} · plan: ${s.plan ?? "none"}`, nextLine].join("\n");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  if (![VALIDATOR, AUDIT].every((f) => fs.existsSync(f))) {
    process.stderr.write("design-expert and design-system-docs must be installed next to this skill\n");
    process.exit(2);
  }
  const s = stage(path.resolve(args.includes("--cwd") ? args[args.indexOf("--cwd") + 1] : process.cwd()));
  process.stdout.write(`${args.includes("--json") ? JSON.stringify(s, null, 2) : formatReport(s)}\n`);
}
