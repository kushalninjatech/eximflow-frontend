// F0-STANDIN: replace with useT / getT from @/lib/i18n (F0 core) once it lands.
/**
 * Minimal message lookup for the shell's namespace (`messages/en/shell.json`) with the ICU subset the shell uses:
 * `{name}`, `{n, plural, =0 {…} one {# …} other {# …}}` and `{v, select, a {…} other {…}}`.
 */
import shell from "@/messages/en/shell.json";

export type Values = Record<string, string | number | null | undefined>;
export type TFn = (key: string, values?: Values) => string;

const catalogues: Record<string, unknown> = { shell };

function lookup(ns: string, key: string): string | undefined {
  let node: unknown = catalogues[ns];
  for (const part of key.split(".")) {
    if (node && typeof node === "object" && part in (node as Record<string, unknown>)) node = (node as Record<string, unknown>)[part];
    else return undefined;
  }
  return typeof node === "string" ? node : undefined;
}

/** Split `a {b} c {d, plural, one {x} other {y}}` into literal and argument parts, respecting nested braces. */
function parse(msg: string): (string | { arg: string; kind?: string; opts?: Record<string, string> })[] {
  const out: (string | { arg: string; kind?: string; opts?: Record<string, string> })[] = [];
  let i = 0;
  let lit = "";
  while (i < msg.length) {
    const ch = msg[i];
    if (ch !== "{") {
      lit += ch;
      i++;
      continue;
    }
    let depth = 1;
    let j = i + 1;
    while (j < msg.length && depth > 0) {
      if (msg[j] === "{") depth++;
      else if (msg[j] === "}") depth--;
      j++;
    }
    const body = msg.slice(i + 1, j - 1);
    if (lit) out.push(lit);
    lit = "";
    const firstComma = body.indexOf(",");
    if (firstComma === -1) out.push({ arg: body.trim() });
    else {
      const arg = body.slice(0, firstComma).trim();
      const rest = body.slice(firstComma + 1);
      const secondComma = rest.indexOf(",");
      const kind = rest.slice(0, secondComma).trim();
      const optsText = rest.slice(secondComma + 1);
      const opts: Record<string, string> = {};
      let k = 0;
      while (k < optsText.length) {
        while (k < optsText.length && /\s/.test(optsText[k])) k++;
        let key = "";
        while (k < optsText.length && optsText[k] !== "{" && !/\s/.test(optsText[k])) key += optsText[k++];
        while (k < optsText.length && optsText[k] !== "{") k++;
        if (k >= optsText.length) break;
        let d = 1;
        let m = k + 1;
        while (m < optsText.length && d > 0) {
          if (optsText[m] === "{") d++;
          else if (optsText[m] === "}") d--;
          m++;
        }
        opts[key] = optsText.slice(k + 1, m - 1);
        k = m;
      }
      out.push({ arg, kind, opts });
    }
    i = j;
  }
  if (lit) out.push(lit);
  return out;
}

const plural = new Intl.PluralRules("en");

export function format(msg: string, values: Values = {}): string {
  return parse(msg)
    .map((part) => {
      if (typeof part === "string") return part;
      const v = values[part.arg];
      if (!part.kind) return v === undefined || v === null ? "" : String(v);
      const opts = part.opts ?? {};
      if (part.kind === "plural") {
        const n = Number(v ?? 0);
        const branch = opts[`=${n}`] ?? opts[plural.select(n)] ?? opts.other ?? "";
        return format(branch.replace(/#/g, new Intl.NumberFormat("en").format(n)), values);
      }
      if (part.kind === "select") return format(opts[String(v)] ?? opts.other ?? "", values);
      return v === undefined || v === null ? "" : String(v);
    })
    .join("");
}

/** Translate without React (server components, metadata, plain functions). */
export function getT(ns = "shell"): TFn {
  return (key, values) => {
    const msg = lookup(ns, key);
    if (msg === undefined) {
      if (process.env.NODE_ENV !== "production") console.warn(`[i18n] missing ${ns}.${key}`);
      return key;
    }
    return format(msg, values);
  };
}

const cache = new Map<string, TFn>();

/** `const t = useT("shell"); t("topbar.search")` */
export function useT(ns = "shell"): TFn {
  let fn = cache.get(ns);
  if (!fn) {
    fn = getT(ns);
    cache.set(ns, fn);
  }
  return fn;
}
