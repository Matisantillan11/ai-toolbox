import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../skills/a11y-auditor/scripts/a11y-scan.mjs", import.meta.url));
const SKILL = fileURLToPath(new URL("../skills/a11y-auditor/SKILL.md", import.meta.url));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "a11y-scan-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

function scan(name, content, ...extra) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, content);
  const run = spawnSync(process.execPath, [SCRIPT, file, "--json", ...extra], { encoding: "utf-8" });
  return { status: run.status, ...(run.stdout ? JSON.parse(run.stdout) : {}) };
}

const cases = [
  ["img-alt", "a.html", '<main>\n<img src="a.png">\n</main>\n', 2],
  ["form-label", "b.html", '<form>\n<input type="text" id="q">\n</form>\n', 2],
  ["accessible-name", "c.html", "<div>\n<button></button>\n</div>\n", 2],
  ["accessible-name", "c2.html", '<div>\n<a href="/x">\n  </a>\n</div>\n', 2],
  ["tabindex-positive", "d.html", '<div>\n<div tabindex="3">x</div>\n</div>\n', 2],
  ["click-non-interactive", "e.tsx", "export const A = () => (\n  <div onClick={go}>x</div>\n);\n", 2],
  ["html-lang", "f.html", "<!doctype html>\n<html>\n<body></body></html>\n", 2],
  ["autoplay", "g.html", '<body>\n<video src="v.mp4" autoplay></video>\n</body>\n', 2],
  ["aria-hidden-focusable", "h.html", '<body>\n<button aria-hidden="true">Go</button>\n</body>\n', 2],
  ["heading-skip", "i.html", "<h1>a</h1>\n<h3>b</h3>\n", 2],
];

for (const [rule, name, content, line] of cases) {
  test(`reports ${rule}`, () => {
    const r = scan(name, content);
    assert.equal(r.status, 1);
    const f = r.findings.find((x) => x.rule === rule);
    assert.ok(f, `expected ${rule}, got ${JSON.stringify(r.findings)}`);
    assert.equal(f.line, line);
  });
}

test("clean fixture exits 0", () => {
  const clean = '<html lang="en">\n<body>\n<h1>T</h1>\n<h2>S</h2>\n<img src="a.png" alt="A">\n<label for="q">Q</label><input id="q">\n<button>Go</button>\n<div role="button" tabindex="0" onClick={f} onKeyDown={f}>x</div>\n</body>\n</html>\n';
  const r = scan("clean.html", clean);
  assert.equal(r.status, 0);
  assert.deepEqual(r.findings, []);
});

test("--json finding shape", () => {
  const r = scan("shape.html", '<img src="a.png">\n');
  assert.equal(r.files, 1);
  const f = r.findings[0];
  assert.deepEqual(Object.keys(f).sort(), ["file", "line", "message", "rule", "sc", "snippet"]);
  assert.equal(f.sc, "1.1.1");
  assert.match(f.snippet, /<img/);
});

test("plain-text output names file:line and rule", () => {
  const file = path.join(dir, "plain.html");
  fs.writeFileSync(file, '<img src="a.png">\n');
  const run = spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf-8" });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /plain\.html:1 {2}img-alt {2}WCAG 1\.1\.1/);
});

test("usage errors exit 2", () => {
  for (const args of [["--nope"], [path.join(dir, "missing")]]) {
    assert.equal(spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf-8" }).status, 2);
  }
});

test("skips node_modules", () => {
  fs.mkdirSync(path.join(dir, "proj", "node_modules"), { recursive: true });
  fs.writeFileSync(path.join(dir, "proj", "node_modules", "x.html"), "<img>");
  assert.equal(spawnSync(process.execPath, [SCRIPT, path.join(dir, "proj")], { encoding: "utf-8" }).status, 0);
});

test("SKILL.md stays lean and its references exist", () => {
  const md = fs.readFileSync(SKILL, "utf-8");
  assert.ok(Buffer.byteLength(md) <= 10500);
  assert.doesNotMatch(md, /IMPORTANT|CRITICAL|MUST|NEVER|Role:/);
  for (const [, rel] of md.matchAll(/\]\((references\/[^)]+)\)/g)) assert.ok(fs.existsSync(path.join(path.dirname(SKILL), rel)), rel);
});
