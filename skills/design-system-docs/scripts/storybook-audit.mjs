#!/usr/bin/env node
// Deterministic Storybook baseline audit: every check code can decide, plus the score.
// The agent quotes this output; it only judges what a script cannot (story quality, docs clarity).
// Items and weights are defined in references/storybook-baseline.md (section 11).
// Usage: node storybook-audit.mjs [--cwd <dir>] [--json]
// Exit: 0 all items pass · 1 gaps (including Storybook absent) · 2 no package.json or usage error.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", "storybook-static", "coverage"]);
const COMPONENT_DIRS = ["components", "src/components", "app/components"];
const STORY_RE = /\.stories\.(tsx?|jsx?|mjs|vue|svelte)$/;
const COMPONENT_RE = /\.(tsx|jsx|vue|svelte)$/;
const NOT_COMPONENT_RE = /(\.stories\.|\.spec\.|\.test\.|\.d\.ts|^index\.|\.types\.)/;
const REQUIRED_ADDONS = ["@storybook/addon-docs", "@storybook/addon-a11y", "@storybook/addon-vitest"];

/** @param {string} root @returns {{items: object[], score: number, max: number, storybook: string, version: string|null}} */
export function audit(root) {
  const pkg = readJson(path.join(root, "package.json"));
  const deps = { ...pkg.peerDependencies, ...pkg.optionalDependencies, ...pkg.dependencies, ...pkg.devDependencies };
  const sbDir = path.join(root, ".storybook");
  const files = walk(root).map((f) => path.relative(root, f));
  const find = (re) => files.filter((f) => re.test(f));

  const main = find(/^\.storybook\/main\.[cm]?[jt]sx?$/)[0];
  const mainSrc = main ? read(path.join(root, main)) : "";
  const storyFiles = find(STORY_RE);
  const storybook = deps.storybook || fs.existsSync(sbDir) || storyFiles.length ? "present" : "absent";
  const version = deps.storybook ?? null;
  const items = [];
  const add = (id, weight, pass, detail, paths = []) => items.push({ id, weight, pass: Boolean(pass), detail, paths });

  const major = Number(String(version ?? "").match(/\d+/)?.[0]);
  add("storybook-10", 10, major === 10, `storybook ${version ?? "not in package.json"} (need major 10)`, ["package.json"]);
  for (const addon of REQUIRED_ADDONS) add(addon.split("/")[1], 5, deps[addon], deps[addon] ? `${addon} ${deps[addon]}` : `${addon} missing`, ["package.json"]);

  // shortcut: framework/addons read by regex over main.*, not evaluated; upgrade to importing main.* if a config builds them dynamically.
  const framework = mainSrc.match(/framework\s*:\s*(?:\{[^}]*?name\s*:\s*)?["'`](@storybook\/[\w-]+)/)?.[1];
  const missingInMain = REQUIRED_ADDONS.filter((a) => !mainSrc.includes(a));
  add("main-config", 10, framework && !missingInMain.length,
    !main ? ".storybook/main.* missing" : `framework ${framework ?? "missing"}; addons missing in main: ${missingInMain.join(", ") || "none"}`, [main ?? ".storybook/main.*"]);
  add("preview", 5, find(/^\.storybook\/preview\.[cm]?[jt]sx?$/).length, "preview.* presence", [".storybook/preview.*"]);
  add("chromatic", 5, deps.chromatic || deps["@chromatic-com/storybook"] || find(/(^|\/)chromatic\.config\.json$/).length, "chromatic dependency or config", ["package.json"]);

  const vitestCfg = find(/^(vitest|vite)\.(config|workspace)\.[cm]?[jt]s$|^vitest\.workspace\.(json)$/).filter((f) => {
    const s = read(path.join(root, f));
    return /storybookTest\s*\(/.test(s) && /browser/.test(s);
  });
  add("vitest-browser", 10, vitestCfg.length, vitestCfg.length ? `storybookTest + browser in ${vitestCfg[0]}` : "no vitest config with storybookTest and browser mode", vitestCfg.length ? vitestCfg : ["vitest.config.*"]);

  // Component files: if any `*.component.*` exist only those count (two-layer components); else every UI source file.
  const compFiles = COMPONENT_DIRS.flatMap((d) => files.filter((f) => f.startsWith(`${d}/`) && COMPONENT_RE.test(f) && !NOT_COMPONENT_RE.test(path.basename(f))));
  const named = compFiles.filter((f) => /\.component\./.test(f));
  const components = named.length ? named : compFiles;
  // shortcut: "co-located" = any stories file in the component's directory; upgrade to name matching if folders hold several components.
  const dirHasStory = (c) => files.some((f) => path.dirname(f) === path.dirname(c) && STORY_RE.test(f));
  const noStory = components.filter((c) => !dirHasStory(c));
  add("stories-colocated", 20, !noStory.length, `${components.length - noStory.length}/${components.length} components have a co-located story`, noStory);

  const stories = storyFiles.map((f) => ({ f, src: read(path.join(root, f)) }));
  // shortcut: CSF3/AllVariants/play detected by regex; upgrade to an AST parse if comments or generated stories cause false results.
  const notCsf3 = stories.filter(({ src }) => !/export\s+default\b/.test(src) || !/export\s+const\s+\w+/.test(src) || /\.bind\(\s*\{\s*\}\s*\)/.test(src));
  add("csf3", 5, stories.length && !notCsf3.length, `${stories.length - notCsf3.length}/${stories.length} story files are CSF3`, notCsf3.map((s) => s.f));
  const noAll = stories.filter(({ src }) => !/export\s+const\s+AllVariants\b/.test(src));
  add("all-variants", 5, stories.length && !noAll.length, `${stories.length - noAll.length}/${stories.length} story files export AllVariants`, noAll.map((s) => s.f));
  const noPlay = stories.filter(({ src }) => !/\bplay\s*[:(]/.test(src));
  add("play-tests", 5, stories.length && !noPlay.length, `${stories.length - noPlay.length}/${stories.length} story files have a play test`, noPlay.map((s) => s.f));

  const mdx = find(/\.mdx$/).filter((f) => /<Meta\s+title=["']Foundations/.test(read(path.join(root, f))));
  add("foundations-mdx", 5, mdx.length, mdx.length ? `Foundations page: ${mdx[0]}` : "no MDX with <Meta title=\"Foundations\" />", mdx.length ? mdx : ["stories/foundations.mdx"]);

  const designFile = path.join(root, "DESIGN.md");
  if (!fs.existsSync(designFile)) add("foundations-tokens", 5, true, "DESIGN.md absent, nothing to match", []);
  else {
    const tokens = designTokens(read(designFile));
    const page = norm(mdx.map((f) => read(path.join(root, f))).join(" "));
    const missing = tokens.filter((t) => !page.includes(norm(t)));
    add("foundations-tokens", 5, mdx.length && tokens.length && !missing.length,
      !mdx.length ? "no Foundations page to match" : `${tokens.length - missing.length}/${tokens.length} DESIGN.md tokens on the Foundations page; missing: ${missing.join(", ") || "none"}`, ["DESIGN.md", ...mdx]);
  }

  const max = items.reduce((n, i) => n + i.weight, 0);
  const score = items.reduce((n, i) => n + (i.pass ? i.weight : 0), 0);
  return { storybook, version, score, max, items };
}

// shortcut: reads token names from the YAML front matter's colors/typography/rounded/spacing blocks line by line; upgrade to a YAML parser for anchors or flow syntax.
function designTokens(md) {
  const fm = md.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
  const tokens = [];
  let inGroup = false;
  for (const line of fm.split("\n")) {
    if (/^\S/.test(line)) inGroup = /^(colors|typography|rounded|spacing):/.test(line);
    else if (inGroup) {
      const m = line.match(/^ {2}["']?([\w.-]+)["']?:/);
      if (m) tokens.push(m[1]);
    }
  }
  return tokens;
}

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** @param {ReturnType<typeof audit>} r */
export function formatReport(r) {
  const lines = [`STORYBOOK AUDIT: ${r.score}/${r.max} (${Math.round((r.score / r.max) * 100)}%)`, `storybook: ${r.storybook}${r.version ? ` (${r.version})` : ""}`];
  for (const i of r.items) lines.push(`${i.pass ? "✅" : "❌"} ${i.id} [${i.pass ? i.weight : 0}/${i.weight}] — ${i.detail}`);
  for (const i of r.items.filter((x) => !x.pass && x.paths.length)) lines.push("", `--- ${i.id}: files ---`, ...i.paths);
  return lines.join("\n");
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : walk(path.join(dir, e.name));
    return e.isFile() ? [path.join(dir, e.name)] : [];
  });
}

function read(file) {
  try {
    return fs.readFileSync(file, "utf-8");
  } catch {
    return "";
  }
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return null;
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const cwdAt = args.indexOf("--cwd");
  const usage = args.some((a, i) => !["--json", "--cwd"].includes(a) && args[i - 1] !== "--cwd") || (cwdAt >= 0 && !args[cwdAt + 1]);
  const root = path.resolve(cwdAt >= 0 && !usage ? args[cwdAt + 1] : process.cwd());
  if (usage || !readJson(path.join(root, "package.json"))) {
    process.stderr.write(usage ? "usage: storybook-audit.mjs [--cwd <dir>] [--json]\n" : `no package.json in ${root}\n`);
    process.exit(2);
  }
  const report = audit(root);
  process.stdout.write(`${args.includes("--json") ? JSON.stringify(report, null, 2) : formatReport(report)}\n`);
  process.exit(report.items.every((i) => i.pass) ? 0 : 1);
}
