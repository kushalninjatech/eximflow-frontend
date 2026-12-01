/**
 * A small ICU MessageFormat subset: `{name}`, `{n, plural, =0 {…} one {# item} other {# items}}`,
 * `{kind, select, a {…} other {…}}` and `{n, number}`. Enough for the `ui` catalogue until lib/i18n lands.
 * F0-STANDIN: replace with lib/i18n (f0-core) formatting.
 */
export type MessageValues = Record<string, string | number | null | undefined>;

type Node = string | { arg: string; kind: "simple" | "number" } | { arg: string; kind: "plural" | "select"; offset: number; cases: Record<string, Node[]> };

function parse(src: string, i = 0, nested = false): [Node[], number] {
  const out: Node[] = [];
  let text = "";
  while (i < src.length) {
    const c = src[i];
    if (c === "'" && src[i + 1] === "'") {
      text += "'";
      i += 2;
      continue;
    }
    if (c === "}" && nested) break;
    if (c === "{") {
      if (text) out.push(text);
      text = "";
      const [node, next] = parseArg(src, i + 1);
      out.push(node);
      i = next;
      continue;
    }
    text += c;
    i++;
  }
  if (text) out.push(text);
  return [out, i];
}

function parseArg(src: string, i: number): [Node, number] {
  const end = src.indexOf("}", i);
  const comma = src.indexOf(",", i);
  if (comma === -1 || comma > end) {
    return [{ arg: src.slice(i, end).trim(), kind: "simple" }, end + 1];
  }
  const arg = src.slice(i, comma).trim();
  const comma2 = src.indexOf(",", comma + 1);
  const kindEnd = comma2 === -1 || comma2 > end ? end : comma2;
  const kind = src.slice(comma + 1, kindEnd).trim();
  if (kind !== "plural" && kind !== "select") return [{ arg, kind: "number" }, end + 1];
  let j = kindEnd + 1;
  const cases: Record<string, Node[]> = {};
  let offset = 0;
  for (;;) {
    while (/\s/.test(src[j] ?? "")) j++;
    if (src[j] === "}" || j >= src.length) return [{ arg, kind, offset, cases }, j + 1];
    let key = "";
    while (j < src.length && !/[\s{]/.test(src[j])) key += src[j++];
    if (key.startsWith("offset:")) {
      offset = Number(key.slice(7));
      continue;
    }
    while (/\s/.test(src[j] ?? "")) j++;
    const [nodes, next] = parse(src, j + 1, true);
    cases[key] = nodes;
    j = next + 1;
  }
}

const cache = new Map<string, Node[]>();

function render(nodes: Node[], values: MessageValues, locale: string, hash?: number): string {
  let out = "";
  for (const n of nodes) {
    if (typeof n === "string") {
      out += hash === undefined ? n : n.replace(/#/g, new Intl.NumberFormat(locale).format(hash));
      continue;
    }
    const v = values[n.arg];
    if (n.kind === "simple") out += v ?? `{${n.arg}}`;
    else if (n.kind === "number") out += typeof v === "number" ? new Intl.NumberFormat(locale).format(v) : (v ?? "");
    else if (n.kind === "select") out += render(n.cases[String(v)] ?? n.cases.other ?? [], values, locale, hash);
    else if (n.kind === "plural") {
      const num = Number(v ?? 0) - n.offset;
      const exact = n.cases[`=${Number(v ?? 0)}`];
      const cat = new Intl.PluralRules(locale).select(num);
      out += render(exact ?? n.cases[cat] ?? n.cases.other ?? [], values, locale, num);
    }
  }
  return out;
}

export function formatIcu(message: string, values: MessageValues = {}, locale = "en"): string {
  let nodes = cache.get(message);
  if (!nodes) {
    nodes = parse(message)[0];
    cache.set(message, nodes);
  }
  return render(nodes, values, locale);
}
