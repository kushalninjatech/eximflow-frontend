/**
 * Tiny ICU MessageFormat reader for catalogue parity tests: lists the arguments (`name:type`) and rich-text
 * tags a message uses, so a translation can be checked against English without a full parser dependency.
 * Handles nested plural/select/selectordinal options and ICU apostrophe quoting.
 */

export type Tree = { [key: string]: string | Tree };

const COMPLEX = new Set(["plural", "select", "selectordinal"]);

/** Flattens a catalogue to `a.b.c → message`. */
export function flatten(tree: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out.set(key, v);
    else for (const [kk, vv] of flatten(v, key)) out.set(kk, vv);
  }
  return out;
}

export type IcuShape = { args: string[]; tags: string[]; error?: string };

/** The sorted arguments (`count:plural`, `name:`) and tags (`<b>`) a message uses. */
export function icuShape(message: string): IcuShape {
  const args = new Set<string>();
  const tags = new Set<string>();
  let i = 0;
  const s = message;

  function fail(msg: string): never {
    throw new Error(`${msg} at ${i} in ${JSON.stringify(s)}`);
  }

  // Parses text until an unmatched "}" (when nested) or end; returns at the "}" without consuming it.
  function text(inPlural: boolean, nested: boolean): void {
    while (i < s.length) {
      const c = s[i];
      if (c === "'") {
        const n = s[i + 1];
        if (n === "'") {
          i += 2;
          continue;
        }
        if (n === "{" || n === "}" || (inPlural && n === "#") || n === "<") {
          const end = s.indexOf("'", i + 1);
          i = end === -1 ? s.length : end + 1;
          continue;
        }
        i++;
        continue;
      }
      if (c === "{") {
        i++;
        argument();
        continue;
      }
      if (c === "}") {
        if (nested) return;
        fail("unbalanced }");
      }
      if (c === "<") {
        const m = /^<\/?([a-zA-Z][\w-]*)\s*\/?>/.exec(s.slice(i));
        if (m) {
          tags.add(m[1]);
          i += m[0].length;
          continue;
        }
      }
      i++;
    }
    if (nested) fail("unclosed {");
  }

  function ws() {
    while (i < s.length && /\s/.test(s[i])) i++;
  }

  function word(): string {
    ws();
    const m = /^[^\s,{}]+/.exec(s.slice(i));
    if (!m) fail("expected a name");
    i += m[0].length;
    ws();
    return m[0];
  }

  function argument(): void {
    const name = word();
    if (s[i] === "}") {
      args.add(`${name}:`);
      i++;
      return;
    }
    if (s[i] !== ",") fail("expected , or }");
    i++;
    const type = word();
    if (s[i] === "}") {
      args.add(`${name}:${type}`);
      i++;
      return;
    }
    if (s[i] !== ",") fail("expected , or }");
    i++;
    if (!COMPLEX.has(type)) {
      // Simple argument with a style (number, ::currency) — skip to the closing brace.
      const end = s.indexOf("}", i);
      if (end === -1) fail("unclosed argument");
      args.add(`${name}:${type}`);
      i = end + 1;
      return;
    }
    args.add(`${name}:${type}`);
    let options = 0;
    let hasOther = false;
    for (;;) {
      ws();
      if (s[i] === "}") {
        i++;
        break;
      }
      const key = word();
      if (key.startsWith("offset:")) continue;
      if (key === "other") hasOther = true;
      if (s[i] !== "{") fail(`expected { after option ${key}`);
      i++;
      text(type !== "select", true);
      i++; // the option's closing brace
      options++;
    }
    if (!options || !hasOther) fail(`${type} needs an "other" option`);
  }

  try {
    text(false, false);
  } catch (e) {
    return { args: [...args].sort(), tags: [...tags].sort(), error: (e as Error).message };
  }
  return { args: [...args].sort(), tags: [...tags].sort() };
}

export type ParityProblem = { key: string; problem: string };

/** Every English key must exist in the translation with the same ICU arguments and tags (and parse). */
export function parity(en: Tree, other: Tree): ParityProblem[] {
  const a = flatten(en);
  const b = flatten(other);
  const problems: ParityProblem[] = [];
  for (const [key, msg] of a) {
    const tr = b.get(key);
    if (tr === undefined) {
      problems.push({ key, problem: "missing" });
      continue;
    }
    if (!tr.trim() && msg.trim()) problems.push({ key, problem: "empty" });
    const x = icuShape(msg);
    const y = icuShape(tr);
    if (y.error && !x.error) problems.push({ key, problem: `invalid ICU: ${y.error}` });
    if (x.args.join() !== y.args.join()) problems.push({ key, problem: `arguments ${x.args.join(" ")} ≠ ${y.args.join(" ")}` });
    if (x.tags.join() !== y.tags.join()) problems.push({ key, problem: `tags ${x.tags.join(" ")} ≠ ${y.tags.join(" ")}` });
  }
  for (const key of b.keys()) if (!a.has(key)) problems.push({ key, problem: "extra (not in English)" });
  return problems;
}
