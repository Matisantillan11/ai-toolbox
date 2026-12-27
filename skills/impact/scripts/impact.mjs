#!/usr/bin/env node
// Deterministic impact tier: the highest of the three rubric ratings, raised by sensitive paths and open requirements.
// The agent rates the dimensions and lists the files it expects to touch; this script decides inline vs propose.
// Usage: node impact.mjs [--criticality <l|m|h>] [--reversibility <l|m|h>] [--observability <l|m|h>]
//                        [--files a,b,c | --diff] [--unclear] [--cwd <dir>] [--json]
// Exit: 0 low (work inline) · 1 medium/high (propose) · 2 usage error or nothing to rate.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const TIERS = ["low", "medium", "high"];
export const DIMENSIONS = ["criticality", "reversibility", "observability"];
// shortcut: path names only, so an auth check in a file called utils.ts goes unseen; the agent's ratings cover that.
export const SENSITIVE = [
  { tier: "high", reason: "auth or security", re: /(^|\/)(auth[nz]?|authenticat\w*|authoriz\w*|oauth|sessions?|login|permissions?|acl|rbac|security|crypto|secrets?|credentials?)([./_-]|$)/i },
  { tier: "high", reason: "money", re: /(^|\/)(billing|payments?|stripe|invoices?|checkout|subscriptions?)([./_-]|$)/i },
  { tier: "high", reason: "data migration or schema", re: /(^|\/)migrations?\/|(^|\/)schema\.(prisma|sql|graphql|rb)$|\.sql$/i },
  { tier: "medium", reason: "public contract", re: /(^|\/)(openapi|swagger)\.(ya?ml|json)$|\.proto$|\.graphql$/i },
  { tier: "medium", reason: "CI or deploy", re: /^\.github\/workflows\/|(^|\/)(Dockerfile|docker-compose\.ya?ml|\.gitlab-ci\.yml)$/i },
  { tier: "medium", reason: "dependencies", re: /(^|\/)(package\.json|pnpm-lock\.yaml|package-lock\.json|yarn\.lock|go\.(mod|sum)|Cargo\.(toml|lock)|requirements\.txt|Gemfile(\.lock)?)$/ },
];

const normalize = (v) => TIERS.find((t) => t === String(v ?? "").toLowerCase() || t[0] === String(v ?? "").toLowerCase()) ?? null;
const max = (...tiers) => TIERS[Math.max(...tiers.map((t) => TIERS.indexOf(t)))];

/** @param {{ratings?: Record<string,string>, files?: string[], unclear?: boolean}} input */
export function assess({ ratings = {}, files = [], unclear = false } = {}) {
  const flags = files.flatMap((file) => SENSITIVE.filter((s) => s.re.test(file)).slice(0, 1).map((s) => ({ file, tier: s.tier, reason: s.reason })));
  const tier = max("low", ...DIMENSIONS.map((d) => normalize(ratings[d]) ?? "low"), ...flags.map((f) => f.tier), unclear ? "medium" : "low");
  return { tier, route: tier === "low" ? "inline" : "propose", flags, unclear };
}

/** Files the working tree changes against HEAD, plus untracked ones. */
function diffFiles(cwd) {
  const git = (...args) => spawnSync("git", args, { cwd, encoding: "utf-8" }).stdout ?? "";
  return [...new Set([git("diff", "--name-only", "HEAD"), git("ls-files", "--others", "--exclude-standard")].join("\n").split("\n").filter(Boolean))].sort();
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const ratings = Object.fromEntries(DIMENSIONS.map((d) => [d, opt(`--${d}`)]));
  const bad = DIMENSIONS.filter((d) => ratings[d] !== undefined && !normalize(ratings[d]));
  const files = args.includes("--diff") ? diffFiles(path.resolve(opt("--cwd") ?? process.cwd())) : (opt("--files") ?? "").split(",").map((f) => f.trim()).filter(Boolean);
  if (bad.length || (!files.length && DIMENSIONS.every((d) => ratings[d] === undefined))) {
    process.stderr.write(`${bad.length ? `invalid rating for ${bad.join(", ")} (low|medium|high)\n` : "nothing to rate\n"}Usage: node impact.mjs [--criticality|--reversibility|--observability low|medium|high] [--files a,b | --diff] [--unclear] [--json]\n`);
    process.exit(2);
  }
  const r = assess({ ratings, files, unclear: args.includes("--unclear") });
  if (args.includes("--json")) process.stdout.write(`${JSON.stringify(r, null, 2)}\n`);
  else {
    process.stdout.write(`tier: ${r.tier} · route: ${r.route}\n`);
    for (const f of r.flags) process.stdout.write(`- ${f.file}: ${f.reason} (${f.tier})\n`);
    if (r.unclear) process.stdout.write("- requirements unclear (medium)\n");
  }
  process.exit(r.route === "inline" ? 0 : 1);
}
