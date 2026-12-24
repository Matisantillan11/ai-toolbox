#!/usr/bin/env node
// Deterministic static a11y scan: reports WCAG violations that code can decide reliably.
// The agent quotes this output; it judges only what a script cannot (contrast, focus order, alt meaning).
// Usage: node a11y-scan.mjs [paths...] [--json]   (default path: cwd)
// Exit: 0 no findings · 1 findings · 2 usage error.
import fs from "node:fs";
import path from "node:path";

const EXTENSIONS = new Set([".html", ".jsx", ".tsx", ".vue", ".svelte"]);
const SKIP_DIRS = new Set(["node_modules", "dist", "build", ".next", ".git"]);
// shortcut: tags are found by regex (handles quotes and two brace levels), not a real parser; upgrade to a JSX/HTML AST when false positives appear.
const TAG = /<([a-z][\w-]*)((?:"[^"]*"|'[^']*'|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}|[^<>"'{}])*)>/g;
const INPUT_NO_LABEL = new Set(["hidden", "submit", "button", "reset", "image"]);
const NON_INTERACTIVE = new Set(["div", "span", "p", "li", "section", "article", "td", "tr", "ul", "img", "label", "h1", "h2", "h3", "h4", "h5", "h6"]);
const FOCUSABLE = new Set(["a", "button", "input", "select", "textarea"]);

const hasAttr = (attrs, name) => new RegExp(`(?:^|\\s)(?:${name})(?=\\s*=|\\s|/|$)`, "i").test(attrs);
const attrValue = (attrs, name) => {
  const m = attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|\\{([^}]*)\\})`, "i"));
  return m ? (m[1] ?? m[2] ?? m[3]).trim() : undefined;
};
const hasSpread = (attrs) => /\{\s*\.\.\./.test(attrs) || /\bv-bind=/.test(attrs);
const hasClick = (attrs) => /(?:^|\s)(?:onClick|@click|v-on:click|on:click)(?=\s*=|\s|\/|$)/.test(attrs);
const hasKey = (attrs) => /(?:^|\s)(?:onKey(?:Down|Up|Press)|@key(?:down|up|press)[\w.]*|v-on:key\w+[\w.]*|on:key(?:down|up|press))(?=\s*=|\s|\/|$)/.test(attrs);

function scanText(text) {
  const out = [];
  const lower = text.toLowerCase();
  const lineAt = (i) => text.slice(0, i).split("\n").length;
  const add = (rule, sc, index, message) => out.push({ rule, sc, line: lineAt(index), message });
  let lastHeading = 0;

  for (const m of text.matchAll(TAG)) {
    const [whole, tag, attrs] = m;
    const at = m.index;
    const selfClosing = attrs.trimEnd().endsWith("/");
    const spread = hasSpread(attrs);
    const named = hasAttr(attrs, "aria-label") || hasAttr(attrs, "aria-labelledby") || hasAttr(attrs, "title");
    const tabindex = attrValue(attrs, "tabindex");

    if (tag === "img" && !hasAttr(attrs, "alt") && !spread) add("img-alt", "1.1.1", at, "img has no alt attribute");

    if (["input", "select", "textarea"].includes(tag) && !spread) {
      const type = (attrValue(attrs, "type") ?? "text").replace(/["']/g, "").toLowerCase();
      if (!(tag === "input" && INPUT_NO_LABEL.has(type)) && !named) {
        const id = attrValue(attrs, "id");
        // shortcut: a dynamic id or a wrapping <label> is trusted; label[for] is matched by text in the same file only, upgrade to a DOM-level check for cross-file labels.
        const dynamicId = id !== undefined && !/^["']?[\w-]+["']?$/.test(id) ;
        const labelFor = id && new RegExp(`(?:for|htmlFor)\\s*=\\s*(?:["']${id.replace(/["']/g, "")}["']|\\{\\s*["']${id.replace(/["']/g, "")}["']\\s*\\})`).test(text);
        const wrapped = lower.lastIndexOf("<label", at) > lower.lastIndexOf("</label", at);
        if (!labelFor && !wrapped && !dynamicId) add("form-label", "3.3.2", at, `${tag} has no label, aria-label, aria-labelledby or matching label[for]`);
      }
    }

    if ((tag === "button" || (tag === "a" && hasAttr(attrs, "href"))) && !selfClosing && !named && !spread) {
      const close = lower.indexOf(`</${tag}`, at + whole.length);
      const inner = close === -1 ? "x" : text.slice(at + whole.length, close);
      // shortcut: any {expression} or <Component/> child is assumed to carry a name; upgrade to runtime axe checks to catch empty dynamic content.
      const unknown = /[{]|<[A-Z]/.test(inner) || /aria-label|<img[^>]*\balt\s*=\s*["'][^"']+/i.test(inner);
      if (!unknown && inner.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, "").trim() === "") add("accessible-name", "4.1.2", at, `${tag} has no accessible name`);
    }

    if (tabindex !== undefined && Number(tabindex.replace(/["']/g, "")) > 0) add("tabindex-positive", "2.4.3", at, "positive tabindex overrides natural focus order");

    if (NON_INTERACTIVE.has(tag) && hasClick(attrs) && !(hasAttr(attrs, "role") && hasKey(attrs))) {
      add("click-non-interactive", "2.1.1", at, `click handler on <${tag}> needs role and a keyboard handler (or use a button)`);
    }

    if (tag === "html" && !hasAttr(attrs, "lang") && !spread) add("html-lang", "3.1.1", at, "html element has no lang attribute");

    if ((tag === "video" || tag === "audio") && hasAttr(attrs, "autoplay|autoPlay") && !(tag === "video" && hasAttr(attrs, "muted"))) {
      add("autoplay", "1.4.2", at, `${tag} autoplays with sound and no pause control guarantee`);
    }

    const hidden = attrValue(attrs, "aria-hidden");
    if (hidden !== undefined && /^["']?true["']?$/.test(hidden) || (hasAttr(attrs, "aria-hidden") && hidden === undefined)) {
      const focusable = (FOCUSABLE.has(tag) && !(tag === "a" && !hasAttr(attrs, "href"))) || (tabindex !== undefined && Number(tabindex.replace(/["']/g, "")) >= 0);
      if (focusable && !(tabindex !== undefined && Number(tabindex.replace(/["']/g, "")) < 0)) add("aria-hidden-focusable", "4.1.2", at, `aria-hidden on focusable <${tag}> hides it from assistive tech but not from the keyboard`);
    }

    const h = tag.match(/^h([1-6])$/);
    if (h) {
      const level = Number(h[1]);
      // shortcut: heading order is checked per file in source order; upgrade to a rendered-page check for headings composed across components.
      if (lastHeading && level > lastHeading + 1) add("heading-skip", "1.3.1", at, `heading jumps from h${lastHeading} to h${level}`);
      lastHeading = level;
    }
  }
  return out;
}

function collect(target, files) {
  const stat = fs.statSync(target);
  if (stat.isFile()) { if (EXTENSIONS.has(path.extname(target))) files.push(target); return; }
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) collect(path.join(target, entry.name), files); }
    else if (EXTENSIONS.has(path.extname(entry.name))) files.push(path.join(target, entry.name));
  }
}

function main(argv) {
  const json = argv.includes("--json");
  const rest = argv.filter((a) => a !== "--json");
  const bad = rest.find((a) => a.startsWith("-"));
  if (bad) return usage(`unknown option ${bad}`);
  const targets = rest.length ? rest : [process.cwd()];
  const files = [];
  for (const t of targets) {
    if (!fs.existsSync(t)) return usage(`path not found: ${t}`);
    collect(t, files);
  }
  const findings = [];
  for (const file of files.sort()) {
    const text = fs.readFileSync(file, "utf-8");
    const lines = text.split("\n");
    for (const f of scanText(text)) findings.push({ ...f, file, snippet: lines[f.line - 1].trim().slice(0, 160) });
  }
  if (json) console.log(JSON.stringify({ files: files.length, findings }, null, 2));
  else {
    for (const f of findings) console.log(`${f.file}:${f.line}  ${f.rule}  WCAG ${f.sc}  ${f.message}\n    ${f.snippet}`);
    console.log(`${findings.length} finding(s) in ${files.length} file(s)`);
  }
  return findings.length ? 1 : 0;
}

function usage(msg) {
  console.error(`a11y-scan: ${msg}\nUsage: node a11y-scan.mjs [paths...] [--json]`);
  return 2;
}

process.exitCode = main(process.argv.slice(2));
