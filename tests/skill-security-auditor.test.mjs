import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const skillDir = fileURLToPath(new URL("../skills/security-auditor/", import.meta.url));
const scanScript = path.join(skillDir, "scripts/secret-scan.mjs");
const { audit } = await import(path.join(skillDir, "scripts/dep-audit.mjs"));

describe("SKILL.md", () => {
  const md = fs.readFileSync(path.join(skillDir, "SKILL.md"), "utf-8");
  test("size, banned words, frontmatter", () => {
    assert.ok(Buffer.byteLength(md) <= 10500);
    assert.doesNotMatch(md, /IMPORTANT|CRITICAL|MUST|NEVER|Role:/);
    assert.doesNotMatch(md, /git (commit|push|add)|gh pr create/);
    assert.match(md, /^---\nname: security-auditor\n/);
  });
  test("referenced paths exist", () => {
    for (const [, p] of md.matchAll(/\]\((references\/[^)]+)\)/g)) assert.ok(fs.existsSync(path.join(skillDir, p)), p);
    for (const [, p] of md.matchAll(/node (scripts\/[\w.-]+)/g)) assert.ok(fs.existsSync(path.join(skillDir, p)), p);
  });
});

describe("secret-scan", () => {
  let dir;
  const sh = (args) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...args], { cwd: dir, encoding: "utf-8" });
  const scan = (...args) => spawnSync("node", [scanScript, ...args], { cwd: dir, encoding: "utf-8" });
  const w = (name, body) => fs.writeFileSync(path.join(dir, name), body);
  const aws = "AKIA" + "ABCDEFGHIJKLMNOP";
  const gh = "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8";

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "secscan-"));
    sh(["init", "-q"]);
    w("readme.md", "hello\n");
    sh(["add", "."]);
    sh(["commit", "-q", "-m", "init"]);
  });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));

  test("clean tree exits 0", () => {
    const r = scan();
    assert.equal(r.status, 0);
    assert.match(r.stdout, /clean/);
  });

  test("detects and masks secrets in untracked and modified files", () => {
    w("cfg.js", `const k = "${aws}";\nconst t = "${gh}";\nconst db = "postgres://admin:s3cr3tPw9@db.example.com/app";\n`);
    w("readme.md", `hello\npassword = "Xk9#mQ2vLp7zRt"\n-----BEGIN RSA PRIVATE KEY-----\n`);
    const r = scan();
    assert.equal(r.status, 1);
    for (const rule of ["aws-access-key", "github-token", "connection-string", "generic-secret", "private-key"]) assert.match(r.stdout, new RegExp(rule));
    assert.match(r.stdout, /AKIA\*\*\*/);
    assert.ok(!r.stdout.includes(aws) && !r.stdout.includes(gh));
    assert.match(r.stdout, /readme\.md:2/);
  });

  test("--json shape and explicit files", () => {
    const r = scan("--json", "cfg.js");
    assert.equal(r.status, 1);
    const j = JSON.parse(r.stdout);
    assert.equal(j.clean, false);
    assert.deepEqual(Object.keys(j.findings[0]).sort(), ["file", "line", "match", "rule"]);
  });

  test("tracked .env is flagged, .env.example is not", () => {
    w(".env", "A=1\n");
    w(".env.example", "A=\n");
    sh(["add", ".env", ".env.example"]);
    const j = JSON.parse(scan("--json", "readme.md").stdout);
    const envs = j.findings.filter((f) => f.rule === "tracked-env-file").map((f) => f.file);
    assert.deepEqual(envs, [".env"]);
  });

  test("not a git repo exits 2", () => {
    const plain = fs.mkdtempSync(path.join(os.tmpdir(), "secscan-plain-"));
    try {
      assert.equal(spawnSync("node", [scanScript, "--cwd", plain], { encoding: "utf-8" }).status, 2);
    } finally {
      fs.rmSync(plain, { recursive: true, force: true });
    }
  });
});

describe("dep-audit", () => {
  const mk = (lock) => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "depaudit-"));
    if (lock) fs.writeFileSync(path.join(d, lock), "");
    return d;
  };
  const npmJson = (v) => JSON.stringify({ metadata: { vulnerabilities: { critical: 0, high: 0, moderate: 0, low: 0, info: 0, ...v } } });

  test("pnpm lockfile with high vulns exits 1 and counts severities", () => {
    const d = mk("pnpm-lock.yaml");
    const calls = [];
    const r = audit({ cwd: d, run: (c, a) => (calls.push([c, ...a].join(" ")), { status: 1, stdout: npmJson({ high: 2, low: 1 }) }) });
    fs.rmSync(d, { recursive: true });
    assert.deepEqual(calls, ["pnpm audit --json"]);
    assert.equal(r.exitCode, 1);
    assert.equal(r.counts.high, 2);
    assert.equal(r.counts.low, 1);
  });

  test("npm lockfile with only moderate exits 0", () => {
    const d = mk("package-lock.json");
    const r = audit({ cwd: d, run: () => ({ status: 1, stdout: npmJson({ moderate: 3 }) }) });
    fs.rmSync(d, { recursive: true });
    assert.equal(r.exitCode, 0);
    assert.equal(r.status, "ok");
  });

  test("yarn falls back to classic when berry tool is missing", () => {
    const d = mk("yarn.lock");
    const seen = [];
    const r = audit({
      cwd: d,
      run: (c, a) => (seen.push(a.join(" ")), a[0] === "npm" ? { status: 1, stdout: "", missing: true } : { status: 0, stdout: npmJson({}) }),
    });
    fs.rmSync(d, { recursive: true });
    assert.equal(seen.length, 2);
    assert.equal(r.exitCode, 0);
  });

  test("missing tool is unchecked, exit 2", () => {
    const d = mk("Cargo.lock");
    const r = audit({ cwd: d, run: () => ({ status: 1, stdout: "", missing: true }) });
    fs.rmSync(d, { recursive: true });
    assert.equal(r.exitCode, 2);
    assert.equal(r.status, "unchecked");
  });

  test("no lockfile exits 2", () => {
    const d = mk();
    const r = audit({ cwd: d, run: () => assert.fail("must not run") });
    fs.rmSync(d, { recursive: true });
    assert.equal(r.exitCode, 2);
  });

  test("unparseable output is unchecked, not a pass", () => {
    const d = mk("package-lock.json");
    const r = audit({ cwd: d, run: () => ({ status: 1, stdout: "garbage" }) });
    fs.rmSync(d, { recursive: true });
    assert.equal(r.exitCode, 2);
  });
});

test("generic-secret: the keyword must end the identifier (tokenize is not a token)", async () => {
  const { scanLine } = await import("../skills/security-auditor/scripts/secret-scan.mjs");
  assert.deepEqual(scanLine("        tokenize = 'unicode61'"), []);
  for (const line of ['access_token = "Zq8vL2mP9xR4tY7w"', 'SECRET_KEY: "Zq8vL2mP9xR4tY7w"', 'apiTokenValue = "Zq8vL2mP9xR4tY7w"']) {
    assert.deepEqual(scanLine(line).map((h) => h.rule), ["generic-secret"], line);
  }
});
