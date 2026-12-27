#!/usr/bin/env node
// Deterministic project scan for AGENTS.md: stack with real versions, package manager, workspaces, check
// commands, env var names, top-level layout, CI and deploy files — every fact with the file it came from —
// plus each workspace package with its kind (frontend / backend / library) and stack.
// The agent writes AGENTS.md from this, adding only what needs judgement (what each directory is for).
// Usage: node detect.mjs [--cwd <dir>] [--json]
// Exit: 0 printed · 2 usage error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// [category, dependency pattern] — the first match per dependency wins.
const CATEGORIES = [
  ["framework", /^(next|nuxt|@remix-run\/\w+|astro|@sveltejs\/kit|svelte|vue|react|react-native|expo|@angular\/core|solid-js|express|fastify|hono|koa|@nestjs\/core|electron)$/],
  ["styling", /^(tailwindcss|styled-components|@emotion\/react|sass|@vanilla-extract\/css|@pandacss\/dev|nativewind)$/],
  ["data", /^(prisma|@prisma\/client|drizzle-orm|mongoose|typeorm|sequelize|kysely|@supabase\/supabase-js|firebase|@tanstack\/react-query|redis|ioredis|pg|postgres|mysql2|better-sqlite3)$/],
  ["testing", /^(vitest|jest|@playwright\/test|cypress|@testing-library\/\w+|mocha|ava|storybook)$/],
  ["build", /^(vite|turbo|nx|webpack|esbuild|rollup|tsup|@biomejs\/biome|eslint|prettier|typescript)$/],
];
const LOCKFILES = [["pnpm-lock.yaml", "pnpm"], ["bun.lockb", "bun"], ["bun.lock", "bun"], ["yarn.lock", "yarn"], ["package-lock.json", "npm"]];
const OTHER_STACKS = [["pyproject.toml", "Python"], ["requirements.txt", "Python"], ["go.mod", "Go"], ["Cargo.toml", "Rust"], ["Gemfile", "Ruby"], ["composer.json", "PHP"], ["pom.xml", "Java (Maven)"], ["build.gradle", "JVM (Gradle)"], ["build.gradle.kts", "JVM (Gradle)"], ["Package.swift", "Swift"], ["pubspec.yaml", "Dart/Flutter"]];
const DEPLOY = ["Dockerfile", "docker-compose.yml", "docker-compose.yaml", "compose.yaml", "vercel.json", "netlify.toml", "fly.toml", "render.yaml", "app.json", "eas.json", "serverless.yml", "Procfile"];
const FRONTEND = /^(next|nuxt|react-dom|vue|svelte|astro|@remix-run\/[\w-]+|@angular\/core|solid-js)$/;
const BACKEND = /^(hono|express|fastify|koa|@nestjs\/core)$/;
const DB_DRIVER = /^(pg|postgres|mysql2|better-sqlite3|drizzle-orm|@prisma\/client|prisma|mongoose|typeorm|kysely)$/;
const SKIP = new Set(["node_modules", "dist", "build", "out", "coverage", "target", "vendor", "__pycache__"]);

/** Dependencies grouped by category, each as "name version". */
export function stackOf(deps) {
  const stack = Object.fromEntries(CATEGORIES.map(([c]) => [c, []]));
  for (const [dep, version] of Object.entries(deps)) {
    const hit = CATEGORIES.find(([, re]) => re.test(dep));
    if (hit) stack[hit[0]].push(`${dep} ${version}`);
  }
  return stack;
}

/** frontend (a UI framework), backend (an HTTP framework, or a database driver without a UI), else library. */
export function kindOf(deps) {
  const names = Object.keys(deps);
  if (names.some((d) => FRONTEND.test(d))) return "frontend";
  if (names.some((d) => BACKEND.test(d) || DB_DRIVER.test(d))) return "backend";
  return "library";
}

/** Package folders the workspace globs match (`apps/*`, `packages/**`, `tools/cli`): folders with a package.json. */
export function workspacePackages(root, globs) {
  const dirs = globs.filter((g) => !g.startsWith("!")).flatMap((g) => {
    const clean = g.replace(/\/\*\*?$/, "").replace(/\/$/, "");
    return /\*$/.test(g) ? entries(path.join(root, clean)).filter((e) => e.isDirectory() && !SKIP.has(e.name) && !e.name.startsWith(".")).map((e) => path.posix.join(clean, e.name)) : [clean];
  });
  return [...new Set(dirs)].sort().flatMap((dir) => {
    const pkg = readJson(path.join(root, dir, "package.json"));
    if (!pkg) return [];
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    return [{ path: dir, name: pkg.name ?? path.basename(dir), kind: kindOf(deps), stack: stackOf(deps) }];
  });
}

/** The list under `packages:` in pnpm-workspace.yaml (other keys such as onlyBuiltDependencies are lists too). */
export function pnpmGlobs(text) {
  const block = text.match(/^packages:[ \t]*\n((?:[ \t]+.*\n?|[ \t]*\n)*)/m)?.[1] ?? "";
  return [...block.matchAll(/^\s*-\s*["']?([^"'\n#]+?)["']?\s*(?:#.*)?$/gm)].map((m) => m[1]);
}

/** @param {string} root */
export async function detect(root) {
  const pkg = readJson(path.join(root, "package.json"));
  const deps = { ...pkg?.dependencies, ...pkg?.devDependencies };
  const stack = stackOf(deps);
  const has = (f) => fs.existsSync(path.join(root, f));
  const nodeVersion = pkg?.engines?.node ?? (has(".nvmrc") ? read(root, ".nvmrc").trim() : has(".node-version") ? read(root, ".node-version").trim() : null);
  const env = [".env.example", ".env.sample", ".env.template"].filter(has).flatMap((f) => read(root, f).split("\n").map((l) => l.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=/)?.[1]).filter(Boolean));
  // Check commands as verify-task will run them; reused from that skill when it's installed alongside.
  const verify = fileURLToPath(new URL("../../verify-task/scripts/verify.mjs", import.meta.url));
  const checks = fs.existsSync(verify) ? (await import(verify)).resolveChecks(root) : null;
  const workspaces = has("pnpm-workspace.yaml") ? pnpmGlobs(read(root, "pnpm-workspace.yaml")) : [].concat(pkg?.workspaces?.packages ?? pkg?.workspaces ?? []);
  return {
    name: pkg?.name ?? path.basename(root),
    kind: pkg ? kindOf(deps) : null,
    languages: [...(pkg ? [deps.typescript || has("tsconfig.json") ? "TypeScript" : "JavaScript"] : []), ...new Set(OTHER_STACKS.filter(([f]) => has(f)).map(([, l]) => l))],
    runtime: nodeVersion ? `node ${nodeVersion}` : null,
    packageManager: pkg?.packageManager ?? LOCKFILES.find(([f]) => has(f))?.[1] ?? (pkg ? "npm (no lockfile)" : null),
    workspaces,
    packages: workspacePackages(root, workspaces),
    stack,
    scripts: Object.keys(pkg?.scripts ?? {}),
    checks: checks ? { source: checks.source, commands: checks.checks.map((c) => `${c.name}: ${c.command}`) } : null,
    env: [...new Set(env)],
    directories: entries(root).filter((e) => e.isDirectory() && !e.name.startsWith(".") && !SKIP.has(e.name)).map((e) => e.name).sort(),
    ci: entries(path.join(root, ".github/workflows")).filter((e) => /\.ya?ml$/.test(e.name)).map((e) => `.github/workflows/${e.name}`).concat(has(".gitlab-ci.yml") ? [".gitlab-ci.yml"] : []),
    deploy: DEPLOY.filter(has),
    agentsMd: has("AGENTS.md") ? "exists: update it" : has("CLAUDE.md") ? "missing (CLAUDE.md exists)" : "missing",
  };
}

const entries = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const read = (root, f) => fs.readFileSync(path.join(root, f), "utf-8");
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf-8")); } catch { return null; } };

export function formatReport(d) {
  const list = (xs) => (xs.length ? xs.join(", ") : "none");
  return [
    `project: ${d.name} · languages: ${list(d.languages)} · runtime: ${d.runtime ?? "not pinned"} · package manager: ${d.packageManager ?? "none"}`,
    `workspaces: ${list(d.workspaces)}`,
    ...d.packages.map((p) => `  ${p.path} (${p.kind}): ${list(Object.values(p.stack).flat())}`),
    ...Object.entries(d.stack).map(([c, xs]) => `${c}: ${list(xs)}`),
    `checks (${d.checks?.source ?? "verify-task not installed"}): ${d.checks ? list(d.checks.commands) : "-"}${d.checks && !d.checks.commands.length ? " → write .ai-toolbox/project.json" : ""}`,
    `other scripts: ${list(d.scripts)}`,
    `env vars (names only): ${list(d.env)}`,
    `top-level directories: ${list(d.directories)}`,
    `ci: ${list(d.ci)} · deploy: ${list(d.deploy)}`,
    `AGENTS.md: ${d.agentsMd}`,
  ].join("\n");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const root = path.resolve(args.includes("--cwd") ? args[args.indexOf("--cwd") + 1] : process.cwd());
  if (!fs.existsSync(root)) {
    process.stderr.write(`no such directory: ${root}\n`);
    process.exit(2);
  }
  const d = await detect(root);
  process.stdout.write(`${args.includes("--json") ? JSON.stringify(d, null, 2) : formatReport(d)}\n`);
}
