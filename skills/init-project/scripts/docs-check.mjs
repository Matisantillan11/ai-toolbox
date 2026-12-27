#!/usr/bin/env node
// Deterministic gate for the agent docs: every planned doc exists, carries its required sections, has no
// unfilled {{placeholder}}, links only to files that exist, and is routed to (AGENTS.md links each sibling doc;
// CLAUDE.md imports AGENTS.md), and each app's AGENTS.md Stack table matches the versions the project pins.
// DESIGN.md is checked by design-expert's validator when it is installed.
// Usage: node docs-check.mjs [--cwd <dir>] [--kind frontend|backend]      (every doc docs-plan.mjs lists)
//        node docs-check.mjs --file <path> --doc <AGENTS.md|FOUNDATIONS.md|…> [--variant monorepo]
// Exit: 0 complete · 1 gaps · 2 usage error.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detect, stackOf } from "./detect.mjs";
import { localVersion } from "../../nodejs-best-practices/scripts/versions.mjs";
import { REQUIRED, blank, plan } from "./docs-plan.mjs";

const DESIGN_VALIDATOR = fileURLToPath(new URL("../../design-expert/scripts/validate-design-md.mjs", import.meta.url));
const ROUTED = ["FOUNDATIONS.md", "DESIGN.md", "SEO.md", "ACCESSIBILITY.md", "SECURITY.md"];

/** `| Area | \`package\` | version |` rows of the Stack section: package → recorded version. */
export function stackRows(text) {
  const body = text.match(/^## Stack[^\n]*\n([\s\S]*?)(?=^#{1,2}\s|(?![\s\S]))/m)?.[1] ?? "";
  return new Map([...body.matchAll(/^\|[^|\n]*\|\s*`([^`]+)`\s*\|\s*v?(\d[^|\s]*)\s*\|/gm)].map((m) => [m[1], m[2]]));
}

/**
 * Where an AGENTS.md Stack table no longer matches its package: a version that drifted from the installed or
 * locked one (only the major, when just a package.json range is known), a framework, styling or data package
 * left out, or a listed package that is no longer a dependency. Local files only, never the network.
 */
export function stackDrift(dir, text, rel) {
  const pkg = (() => { try { return JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf-8")); } catch { return null; } })();
  if (!pkg || !/^## Stack/m.test(text)) return []; // no table yet: "missing section Stack" already says it
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const rows = stackRows(text);
  const problems = [];
  for (const [name, recorded] of rows) {
    if (name === "node") continue; // the runtime isn't a dependency; versions.mjs --node checks its pin
    if (!(name in deps)) { problems.push(`${rel}: Stack lists ${name}, which is no longer a dependency`); continue; }
    const actual = localVersion(dir, name);
    const differs = actual && (actual.source === "range" ? Number.parseInt(actual.version, 10) !== Number.parseInt(recorded, 10) : actual.version !== recorded);
    if (differs) problems.push(`${rel}: Stack says ${name} ${recorded}, the project has ${actual.version} (${actual.source})`);
  }
  const { framework, styling, data } = stackOf(deps);
  for (const name of [...framework, ...styling, ...data].map((d) => d.slice(0, d.lastIndexOf(" ")))) {
    if (!rows.has(name)) problems.push(`${rel}: Stack is missing ${name}`);
  }
  return problems;
}

/** Gaps in one doc. `file` is absolute; messages name it relative to `root`. */
export function checkDoc(root, file, doc, variant = null) {
  const rel = path.relative(root, file) || file;
  if (!fs.existsSync(file)) return [`${rel}: missing`];
  const text = fs.readFileSync(file, "utf-8");
  const problems = [];
  const headings = [...text.matchAll(/^#{1,4}\s+(.+?)\s*$/gm)].map((m) => m[1].toLowerCase());
  for (const h of REQUIRED[variant === "monorepo" ? `${doc}#monorepo` : doc] ?? []) {
    const [name, ...aliases] = h.split("|");
    if (!h.split("|").some((n) => headings.some((x) => x.startsWith(n.toLowerCase())))) problems.push(`${rel}: missing section ${name}${aliases.length ? ` (or ${aliases.join(", ")})` : ""}`);
  }
  text.split("\n").forEach((line, i) => { if (/\{\{[^}]*\}\}/.test(line)) problems.push(`${rel}:${i + 1}: unfilled placeholder ${line.match(/\{\{[^}]*\}\}/)[0]}`); });
  if (doc === "CLAUDE.md" && !/^@AGENTS\.md\s*$/m.test(text)) problems.push(`${rel}: doesn't import @AGENTS.md`);
  const dir = path.dirname(file);
  const links = [...text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)].map((m) => m[1]).filter((t) => !/^[a-z][a-z0-9+.-]*:/i.test(t));
  for (const target of links) if (!fs.existsSync(path.resolve(dir, target))) problems.push(`${rel}: links to missing ${target}`);
  if (doc === "AGENTS.md" && variant !== "monorepo") problems.push(...stackDrift(dir, text, rel));
  if (doc === "AGENTS.md") {
    const linked = new Set(links.map((t) => path.resolve(dir, t)));
    const mentions = (target) => linked.has(target) || text.includes(path.relative(dir, target));
    for (const sibling of ROUTED) if (fs.existsSync(path.join(dir, sibling)) && !mentions(path.join(dir, sibling))) problems.push(`${rel}: doesn't route to ${sibling}`);
  }
  if (doc === "DESIGN.md" && fs.existsSync(DESIGN_VALIDATOR)) {
    const r = spawnSync(process.execPath, [DESIGN_VALIDATOR, file], { encoding: "utf-8" });
    if (r.status !== 0) problems.push(`${rel}: fails design-expert's validate-design-md.mjs (run it for details)`);
  }
  return problems;
}

/** Gaps across every doc the plan lists; a monorepo root AGENTS.md also links each package's AGENTS.md. */
export function checkProject(root, entries) {
  const problems = entries.filter((e) => !e.owner.startsWith("none")).flatMap((e) => checkDoc(root, path.join(root, e.file), e.doc, e.variant));
  const rootAgents = path.join(root, "AGENTS.md");
  if (entries.some((e) => e.variant === "monorepo") && fs.existsSync(rootAgents)) {
    const text = fs.readFileSync(rootAgents, "utf-8");
    for (const e of entries.filter((x) => x.doc === "AGENTS.md" && x.file !== "AGENTS.md")) if (!text.includes(e.file)) problems.push(`AGENTS.md: doesn't link ${e.file}`);
  }
  return [...new Set(problems)];
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const root = path.resolve(opt("--cwd") ?? process.cwd());
  const usage = () => {
    process.stderr.write("Usage: node docs-check.mjs [--cwd <dir>] [--kind frontend|backend] | --file <path> --doc <name> [--variant monorepo]\n");
    process.exit(2);
  };
  let problems;
  if (opt("--file")) {
    const doc = opt("--doc");
    if (!doc || !(doc in REQUIRED || ["CLAUDE.md", "DESIGN.md"].includes(doc))) usage();
    problems = checkDoc(root, path.resolve(opt("--file")), doc, opt("--variant") ?? null);
  } else {
    const kind = opt("--kind");
    const hasPkg = fs.existsSync(path.join(root, "package.json"));
    if (!fs.existsSync(root) || (!hasPkg && !["frontend", "backend"].includes(kind))) usage();
    problems = checkProject(root, plan(root, hasPkg ? await detect(root) : blank(root, kind)));
  }
  process.stdout.write(problems.length ? `docs have gaps:\n${problems.map((p) => `- ${p}`).join("\n")}\n` : "docs complete\n");
  process.exitCode = problems.length ? 1 : 0;
}
