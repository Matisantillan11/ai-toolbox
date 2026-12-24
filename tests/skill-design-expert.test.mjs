import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../skills/design-expert/scripts/validate-design-md.mjs", import.meta.url));
const SKILL = fileURLToPath(new URL("../skills/design-expert/SKILL.md", import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "design-md-"));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const FRONT = `---
version: alpha
name: Demo # comment
description: "Warm surfaces: one accent."
colors:
  background: "#FFFFFF"
  foreground: "var(--color-foreground)"
  primary: "oklch(0.5 0.2 250)"
  primary-foreground: "rgb(255, 255, 255)"
  border: "#eee"
typography:
  body: { fontFamily: "Inter", fontSize: 16, fontWeight: 400, lineHeight: 1.5, letterSpacing: "0.01em" }
rounded: { none: 0px, md: 8px, full: 9999px }
spacing:
  unit: 4px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
---
`;
const BODY = `
## Overview

Uses {colors.background}, {colors.foreground}, {colors.border}, {spacing.unit}, {rounded.none}, {rounded.full}.

## Colors

{colors.primary} and {colors.primary-foreground}.

## Typography

{typography.body}

\`\`\`
{not.a.ref}
\`\`\`

## Layout

## Elevation & Depth

Shadow-free system.

## Shapes

{rounded.md}

## Components

_Not yet defined_

## Do's and Don'ts

### Do

- Use {colors.primary} for actions.
- Pair {colors.primary} with {colors.primary-foreground}.
- Round buttons with {rounded.md}.

### Don't

- Don't apply {rounded.full} to cards.
- Don't hard-code hex outside {colors.background}.
- Don't use shadows.
`;

function run(content, ...args) {
  const dir = fs.mkdtempSync(path.join(tmp, "case-"));
  const file = path.join(dir, "DESIGN.md");
  if (content !== null) fs.writeFileSync(file, content);
  const r = spawnSync(process.execPath, [SCRIPT, file, ...args], { encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const valid = FRONT + BODY;

test("valid fixture passes with exit 0", () => {
  const r = run(valid);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /PASS: 0 errors, 0 warnings/);
});

const errorCases = {
  "no front matter": [BODY, /front matter missing/],
  "missing required group": [valid.replace(/^spacing:\n {2}unit: 4px\n/m, ""), /missing required key "spacing"/],
  "bad color": [valid.replace('"#eee"', '"red"'), /colors\.border: malformed color/],
  "bad radius": [valid.replace("md: 8px", "md: big"), /rounded\.md: malformed length/],
  "bad font weight": [valid.replace("fontWeight: 400", "fontWeight: 450"), /fontWeight: malformed/],
  "duplicate key": [valid.replace('  border: "#eee"\n', '  border: "#eee"\n  border: "#ddd"\n'), /duplicate key "colors.border"/],
  "unresolved body ref": [valid.replace("{colors.border}", "{colors.nope}"), /\{colors\.nope\} does not resolve/],
  "unresolved component ref": [valid.replace('"{rounded.md}"', '"{rounded.xl}"'), /\{rounded\.xl\} does not resolve/],
  "missing section": [valid.replace("## Shapes", "## Shape"), /section "## Shapes" is missing/],
  "section out of order": [valid.replace("## Layout", "## Shapes TMP").replace("## Shapes\n", "## Layout\n").replace("## Shapes TMP", "## Shapes"), /out of order/],
  "hedge word": [valid.replace("Shadow-free system.", "Probably shadow-free."), /hedge word "Probably"/],
  "too few Do bullets": [valid.replace("- Round buttons with {rounded.md}.\n", ""), /"### Do" has 2 bullets/],
  "non-imperative bullet": [valid.replace("- Use {colors.primary} for actions.", "- Consider {colors.primary} for actions."), /not imperative/],
};
for (const [name, [content, re]] of Object.entries(errorCases))
  test(`error: ${name}`, () => {
    const r = run(content);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, re);
  });

test("unused tokens and missing foreground pairs warn but exit 0", () => {
  const content = valid.replace('  border: "#eee"\n', '  border: "#eee"\n  muted: "#999"\n  extra: "#123"\n');
  const r = run(content);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /warning: unused token \{colors\.muted\}/);
  assert.match(r.out, /warning: colors\.muted has no muted-foreground pair/);
});

test("missing file and usage errors exit 2", () => {
  assert.equal(run(null).code, 2);
  assert.equal(run(valid, "--bogus").code, 2);
});

test("--json output shape", () => {
  const ok = run(valid, "--json");
  const parsed = JSON.parse(ok.out);
  assert.deepEqual(Object.keys(parsed).sort(), ["errors", "file", "valid", "warnings"]);
  assert.equal(parsed.valid, true);
  const bad = run(BODY, "--json");
  assert.equal(bad.code, 1);
  assert.equal(JSON.parse(bad.out).valid, false);
  assert.ok(JSON.parse(bad.out).errors.length > 0);
});

test("SKILL.md stays lean and links existing references", () => {
  const text = fs.readFileSync(SKILL, "utf8");
  assert.ok(Buffer.byteLength(text) <= 10500);
  assert.doesNotMatch(text, /IMPORTANT|CRITICAL|MUST|NEVER|Role:/);
  assert.match(text, /^name: design-expert$/m);
  for (const [, rel] of text.matchAll(/\]\((references\/[^)]+)\)/g))
    assert.ok(fs.existsSync(path.join(path.dirname(SKILL), rel)), rel);
});
