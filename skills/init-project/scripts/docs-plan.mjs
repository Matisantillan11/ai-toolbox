#!/usr/bin/env node
// Deterministic docs plan: which agent docs a project needs, where each one goes, who writes it, and whether
// it is new or an update. Single repo → every doc at the root. Monorepo → the root keeps only the shared
// docs (AGENTS.md, CLAUDE.md) and each workspace package gets its own, by kind.
// Usage: node docs-plan.mjs [--cwd <dir>] [--kind frontend|backend] [--json]   (--kind: blank project, no package.json yet)
// Exit: 0 printed · 2 usage error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detect } from "./detect.mjs";

const TEMPLATES = fileURLToPath(new URL("../references/templates/", import.meta.url));

/**
 * Headings every doc of this kind must carry; docs-check.mjs and the template tests enforce them. `A|B`: an
 * existing doc may use B for the same section, so an update doesn't add a duplicate. Templates use A.
 */
export const REQUIRED = {
  "AGENTS.md": ["Stack", "Commands|Scripts", "Project documentation|Always read", "Non-negotiables", "Definition of done"],
  "AGENTS.md#monorepo": ["Packages", "Workspace rules", "Project documentation|Always read"],
  "FOUNDATIONS.md": ["Principles", "Architecture|Module structure|Folder structure", "File naming", "Testing", "Open questions"],
  "SEO.md": ["Rules", "Stop and ask", "Verify before done"],
  "ACCESSIBILITY.md": ["Rules", "Stop and ask", "Verify before done"],
  "SECURITY.md": ["Rules", "Stop and ask", "Verify before done"],
};

/** Docs for one app or package of a kind. `single` adds FOUNDATIONS to a standalone library. */
function docsFor(kind, stack, { single = false } = {}) {
  const next = stack.framework.some((f) => f.startsWith("next "));
  const docs = [
    { doc: "AGENTS.md", variant: "app", owner: "init-project" },
    { doc: "CLAUDE.md", variant: null, owner: "init-project" },
  ];
  if (kind === "frontend") {
    docs.push(
      next ? { doc: "FOUNDATIONS.md", variant: "nextjs", owner: "nextjs-best-practices" } : { doc: "FOUNDATIONS.md", variant: "frontend", owner: "none: no best-practices skill for this framework" },
      { doc: "DESIGN.md", variant: null, owner: "design-expert" },
      { doc: "SEO.md", variant: null, owner: "init-project" },
      { doc: "ACCESSIBILITY.md", variant: null, owner: "init-project" },
      { doc: "SECURITY.md", variant: "web", owner: "init-project" },
    );
  } else if (kind === "backend") {
    docs.push({ doc: "FOUNDATIONS.md", variant: "nodejs", owner: "nodejs-best-practices" }, { doc: "SECURITY.md", variant: "api", owner: "init-project" });
  } else if (single) {
    docs.push({ doc: "FOUNDATIONS.md", variant: "nodejs", owner: "nodejs-best-practices" });
  }
  return docs;
}

/** A blank project's facts: no package.json yet, so the user's chosen kind (frontend means Next.js). */
export function blank(root, kind) {
  return { name: path.basename(root), kind, packages: [], stack: { framework: kind === "frontend" ? ["next latest"] : [] } };
}

/** @param {string} root @param {Pick<Awaited<ReturnType<typeof detect>>, "name" | "kind" | "packages" | "stack">} d */
export function plan(root, d) {
  const at = (dir, entry, pkg) => {
    const file = dir ? path.posix.join(dir, entry.doc) : entry.doc;
    // init-project's own docs come from references/templates/<DOC>[.<variant>].md; CLAUDE.md is just `@AGENTS.md`.
    const name = `${entry.doc.replace(/\.md$/, "")}${entry.variant ? `.${entry.variant}` : ""}.md`;
    const template = entry.owner === "init-project" && entry.doc !== "CLAUDE.md" ? path.join(TEMPLATES, name) : null;
    return { file, ...entry, template, package: pkg, status: fs.existsSync(path.join(root, file)) ? "update" : "create" };
  };
  if (!d.packages.length) return docsFor(d.kind ?? "library", d.stack, { single: true }).map((e) => at("", e, d.name));
  return [
    at("", { doc: "AGENTS.md", variant: "monorepo", owner: "init-project" }, d.name),
    at("", { doc: "CLAUDE.md", variant: null, owner: "init-project" }, d.name),
    ...d.packages.flatMap((p) => docsFor(p.kind, p.stack).map((e) => at(p.path, e, `${p.name} (${p.kind})`))),
  ];
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const root = path.resolve(args.includes("--cwd") ? args[args.indexOf("--cwd") + 1] : process.cwd());
  const kind = args.includes("--kind") ? args[args.indexOf("--kind") + 1] : undefined;
  const hasPkg = fs.existsSync(path.join(root, "package.json"));
  if (!fs.existsSync(root) || (kind !== undefined && !["frontend", "backend"].includes(kind)) || (!hasPkg && !kind)) {
    process.stderr.write(`${hasPkg || kind ? "" : `no package.json in ${root}: a blank project needs --kind frontend|backend\n`}Usage: node docs-plan.mjs [--cwd <dir>] [--kind frontend|backend] [--json]\n`);
    process.exit(2);
  }
  const entries = plan(root, hasPkg ? await detect(root) : blank(root, kind));
  if (args.includes("--json")) process.stdout.write(`${JSON.stringify(entries, null, 2)}\n`);
  else for (const e of entries) process.stdout.write(`${e.status.padEnd(6)}  ${e.file.padEnd(32)}  ${e.doc === "CLAUDE.md" ? "write `@AGENTS.md`" : e.template ?? e.owner}\n`);
}
