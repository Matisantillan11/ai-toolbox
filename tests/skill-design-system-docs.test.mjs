import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const skillDir = fileURLToPath(new URL("../skills/design-system-docs/", import.meta.url));
const script = path.join(skillDir, "scripts/storybook-audit.mjs");
const dirs = [];
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const GOOD_STORY = `import type { Meta } from "@storybook/nextjs-vite";
const meta = { title: "UI/Button" } satisfies Meta;
export default meta;
export const AllVariants = {};
export const Clickable = { play: async () => {} };
`;
const PKG = {
  devDependencies: {
    storybook: "^10.0.0",
    "@storybook/addon-docs": "^10",
    "@storybook/addon-a11y": "^10",
    "@storybook/addon-vitest": "^10",
    "@chromatic-com/storybook": "^5",
  },
};

/** Writes a fixture project; `tweak` mutates the file map before writing. */
function fixture(tweak = () => {}) {
  const files = {
    "package.json": JSON.stringify(PKG),
    ".storybook/main.ts": `export default { framework: "@storybook/nextjs-vite", addons: ["@storybook/addon-vitest", "@storybook/addon-docs", "@storybook/addon-a11y"] };`,
    ".storybook/preview.tsx": "export default {};",
    "vitest.config.mts": `import { storybookTest } from "@storybook/addon-vitest/vitest-plugin"; export default { test: { browser: { enabled: true }, plugins: [storybookTest({})] } };`,
    "components/ui/button/button.component.tsx": "export default function Button() { return null; }",
    "components/ui/button/button.stories.tsx": GOOD_STORY,
    "stories/foundations.mdx": `<Meta title="Foundations" />\n# Foundations\nprimary surface`,
    "DESIGN.md": `---\ncolors:\n  primary: "#000"\n  surface: "#fff"\n---\n# Design`,
  };
  tweak(files);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sb-audit-"));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    if (content === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  }
  return dir;
}

function run(dir, ...args) {
  const r = spawnSync(process.execPath, [script, "--cwd", dir, "--json", ...args], { encoding: "utf-8" });
  return { status: r.status, report: r.status === 2 ? null : JSON.parse(r.stdout) };
}
const failing = (report) => report.items.filter((i) => !i.pass).map((i) => i.id);

const absent = (f) => {
  for (const k of Object.keys(f)) f[k] = null;
  f["package.json"] = "{}";
};

describe("storybook-audit", () => {
  test("full baseline passes with max score", () => {
    const { status, report } = run(fixture());
    assert.deepEqual(failing(report), []);
    assert.equal(status, 0);
    assert.equal(report.score, report.max);
    assert.equal(report.max, 100);
  });

  test("storybook absent exits 1 and flags it", () => {
    const { status, report } = run(fixture(absent));
    assert.equal(status, 1);
    assert.equal(report.storybook, "absent");
  });

  test("text report carries the absent flag and score", () => {
    const dir = fixture(absent);
    const r = spawnSync(process.execPath, [script, "--cwd", dir], { encoding: "utf-8" });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /storybook: absent/);
    assert.match(r.stdout, /STORYBOOK AUDIT: \d+\/100/);
  });

  const gaps = [
    ["missing addon", "addon-a11y", (f) => (f["package.json"] = JSON.stringify({ devDependencies: { ...PKG.devDependencies, "@storybook/addon-a11y": undefined } }))],
    ["component without stories", "stories-colocated", (f) => (f["components/ui/button/button.stories.tsx"] = null)],
    ["stories without AllVariants", "all-variants", (f) => (f["components/ui/button/button.stories.tsx"] = GOOD_STORY.replace("AllVariants", "Other"))],
    ["stories without play", "play-tests", (f) => (f["components/ui/button/button.stories.tsx"] = GOOD_STORY.replace("play:", "noplay:"))],
    ["missing Foundations MDX", "foundations-mdx", (f) => (f["stories/foundations.mdx"] = null)],
    ["token missing from Foundations", "foundations-tokens", (f) => (f["stories/foundations.mdx"] = `<Meta title="Foundations" />\nprimary`)],
  ];
  for (const [name, id, tweak] of gaps) {
    test(`gap: ${name} fails ${id}`, () => {
      const { status, report } = run(fixture(tweak));
      assert.equal(status, 1);
      assert.ok(failing(report).includes(id), `expected ${id} in ${failing(report)}`);
      assert.ok(report.score < report.max);
    });
  }

  test("no package.json exits 2", () => {
    const dir = fixture((f) => (f["package.json"] = null));
    assert.equal(run(dir).status, 2);
  });

  test("unknown flag exits 2", () => {
    assert.equal(run(fixture(), "--bogus").status, 2);
  });

  test("json shape", () => {
    const { report } = run(fixture());
    assert.deepEqual(Object.keys(report).sort(), ["items", "max", "score", "storybook", "version"]);
    assert.deepEqual(Object.keys(report.items[0]).sort(), ["detail", "id", "pass", "paths", "weight"]);
  });
});

describe("SKILL.md", () => {
  const md = fs.readFileSync(path.join(skillDir, "SKILL.md"), "utf-8");
  test("size, banned words, frontmatter, references exist", () => {
    assert.ok(Buffer.byteLength(md) <= 10500);
    assert.doesNotMatch(md, /IMPORTANT|CRITICAL|MUST|NEVER|Role:/);
    assert.doesNotMatch(md, /git (commit|push|add)|gh pr create/);
    assert.match(md, /^---\nname: design-system-docs\n/);
    assert.match(md, /scripts\/storybook-audit\.mjs/);
    for (const [, rel] of md.matchAll(/\]\((references\/[^)]+)\)/g)) assert.ok(fs.existsSync(path.join(skillDir, rel)), rel);
  });
});
