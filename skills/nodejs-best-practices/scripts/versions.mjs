#!/usr/bin/env node
// Deterministic version resolution for FOUNDATIONS.md: the version each package really runs at, so the rules
// match it. Existing project: installed (node_modules) → lockfile → package.json range. Not declared (blank
// project): the latest stable from the npm registry; Node: the pinned version, else the current LTS.
// Only public package names leave the machine; offline, a version is "unknown", never guessed.
// Usage: node versions.mjs --packages next,react [--node] [--cwd <dir>] [--json]
// Exit: 0 every version resolved · 1 some unknown · 2 usage error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TIMEOUT_MS = 5000;
const clean = (v) => v?.replace(/^[\^~>=<v\s]+/, "").split(/\s/)[0] || null;
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf-8")); } catch { return null; } };

/** `file` in `start` or the nearest ancestor (a monorepo app reads the root's lockfile and hoisted node_modules). */
function upward(start, file) {
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, file))) return path.join(dir, file);
    if (path.dirname(dir) === dir) return null;
  }
}

/** The version a lockfile pins for `name`: pnpm (v6–v9), npm (package-lock v2+) or yarn (v1 and berry). */
export function fromLockfile(text, kind, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  if (kind === "npm") return JSON.parse(text).packages?.[`node_modules/${name}`]?.version ?? null;
  const re = kind === "pnpm" ? new RegExp(`^ {2}['"]?/?${esc}@(\\d[^:('"\\s]*)['"]?:`, "m") : new RegExp(`^"?${esc}@[^\\n]*:\\n\\s+version:? "?([^"\\s]+)"?`, "m");
  return text.match(re)?.[1] ?? null;
}

async function getJson(url, fetchImpl) {
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

/** The version the project itself pins, with no network: installed → lockfile → package.json range, else null. */
export function localVersion(root, name) {
  const installed = upward(root, path.join("node_modules", name, "package.json"));
  const version = installed && readJson(installed)?.version;
  if (version) return { version, source: "installed" };
  for (const [file, kind] of [["pnpm-lock.yaml", "pnpm"], ["package-lock.json", "npm"], ["yarn.lock", "yarn"]]) {
    const lock = upward(root, file);
    const locked = lock && fromLockfile(fs.readFileSync(lock, "utf-8"), kind, name);
    if (locked) return { version: locked, source: "lockfile" };
  }
  const range = { ...readJson(path.join(root, "package.json"))?.dependencies, ...readJson(path.join(root, "package.json"))?.devDependencies }[name];
  return range && !/^(catalog|workspace):/.test(range) && clean(range) ? { version: clean(range), source: "range" } : null;
}

/** The registry's latest stable version of a package, or null offline. */
export async function latestVersion(name, fetchImpl = globalThis.fetch) {
  return (await getJson(`https://registry.npmjs.org/${name.replace("/", "%2f")}/latest`, fetchImpl))?.version ?? null;
}

/** One package: {name, version, major, source}; undeclared packages fall back to the registry's latest. */
async function resolvePackage(root, name, fetchImpl) {
  const local = localVersion(root, name);
  const latest = local ? null : await latestVersion(name, fetchImpl);
  const version = local?.version ?? latest ?? null;
  return { name, version, major: version ? Number.parseInt(version, 10) : null, source: local?.source ?? (latest ? "latest" : "unknown") };
}

/** Node: the project's pin (engines.node, .nvmrc, .node-version), else the newest LTS release. */
async function resolveNode(root, fetchImpl) {
  const pkg = readJson(path.join(root, "package.json"));
  const pinFile = [".nvmrc", ".node-version"].map((f) => upward(root, f)).find(Boolean);
  const pin = clean(pkg?.engines?.node ?? (pinFile && fs.readFileSync(pinFile, "utf-8").trim()));
  if (pin && /^\d/.test(pin)) return { name: "node", version: pin, major: Number.parseInt(pin, 10), source: "range" };
  const index = await getJson("https://nodejs.org/dist/index.json", fetchImpl);
  const lts = Array.isArray(index) ? index.find((r) => r.lts) : null;
  const version = clean(lts?.version);
  return { name: "node", version, major: version ? Number.parseInt(version, 10) : null, source: version ? "lts" : "unknown" };
}

/** @param {string} root @param {string[]} names @param {{node?: boolean, fetch?: typeof fetch}} [opts] */
export async function resolveVersions(root, names, { node = false, fetch: fetchImpl = globalThis.fetch } = {}) {
  const out = await Promise.all(names.map((n) => resolvePackage(root, n, fetchImpl)));
  return node ? [await resolveNode(root, fetchImpl), ...out] : out;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const names = (opt("--packages") ?? "").split(",").map((n) => n.trim()).filter(Boolean);
  const root = path.resolve(opt("--cwd") ?? process.cwd());
  if ((!names.length && !args.includes("--node")) || !fs.existsSync(root)) {
    process.stderr.write("Usage: node versions.mjs --packages <a,b> [--node] [--cwd <dir>] [--json]\n");
    process.exit(2);
  }
  const list = await resolveVersions(root, names, { node: args.includes("--node") });
  if (args.includes("--json")) process.stdout.write(`${JSON.stringify(list, null, 2)}\n`);
  else for (const v of list) process.stdout.write(`${v.name.padEnd(20)} ${(v.version ?? "unknown").padEnd(12)} ${v.source}\n`);
  process.exitCode = list.some((v) => v.source === "unknown") ? 1 : 0;
}
