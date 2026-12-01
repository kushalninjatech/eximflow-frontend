// Report-only: lists user-visible text in JSX that doesn't go through t() (plan §2 i18n, §12.5).
// Finds JSX text with letters and string literals in text-bearing attributes (aria-label, title,
// placeholder, alt, label…). Exits 0; it's a to-do list, not a gate (yet).
//
//   pnpm check:strings                    # app/ and components/
//   pnpm check:strings components/sales   # one module
//   pnpm check:strings --summary          # counts per file only
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

const args = process.argv.slice(2);
const summary = args.includes("--summary");
const roots = args.filter((a) => !a.startsWith("--"));
const dirs = roots.length ? roots : ["app", "components"];
const TEXT_ATTRS = new Set(["aria-label", "aria-description", "aria-placeholder", "title", "placeholder", "alt", "label", "description", "emptyText", "hint", "helperText", "tooltip", "confirmLabel", "cancelLabel"]);
const LETTERS = /\p{L}{2,}/u;
const IGNORE_TEXT = /^(?:[\s·•—–\-:/|()[\],.%+×#@&*!?'"’‘“”…↑↓←→⌘⇧⌥⏎]|\d)*$/u;

const findings = [];

function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === "__tests__" || name === "node_modules" || name === "(dev)") continue;
      walk(p);
    } else if (name.endsWith(".tsx")) scan(p);
  }
}

function scan(file) {
  const src = readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const add = (node, text, kind) => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    findings.push({ file: relative(process.cwd(), file), line: line + 1, kind, text: text.trim().replace(/\s+/g, " ").slice(0, 80) });
  };
  const visit = (node) => {
    if (ts.isJsxText(node)) {
      const text = node.getText(sf);
      if (LETTERS.test(text) && !IGNORE_TEXT.test(text)) add(node, text, "text");
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText(sf);
      if (TEXT_ATTRS.has(name)) {
        const init = node.initializer;
        const lit = ts.isStringLiteral(init) ? init : ts.isJsxExpression(init) && init.expression && (ts.isStringLiteral(init.expression) || ts.isNoSubstitutionTemplateLiteral(init.expression)) ? init.expression : null;
        if (lit && LETTERS.test(lit.text)) add(node, `${name}="${lit.text}"`, "attr");
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

dirs.forEach(walk);

const byFile = new Map();
for (const f of findings) byFile.set(f.file, (byFile.get(f.file) ?? 0) + 1);

if (summary) {
  for (const [file, n] of [...byFile].sort((a, b) => b[1] - a[1])) console.log(`${String(n).padStart(4)}  ${file}`);
} else {
  for (const f of findings) console.log(`${f.file}:${f.line}  [${f.kind}] ${f.text}`);
}
console.log(`\n${findings.length} untranslated string(s) in ${byFile.size} file(s). Route them through useT()/getT() (lib/i18n).`);
