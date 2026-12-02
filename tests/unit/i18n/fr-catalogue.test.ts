/**
 * French catalogue (wave F8): every English key exists in French, with the same ICU arguments (name and type),
 * the same rich-text tags and the same plural/select options, and no stale keys English no longer has.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NAMESPACES } from "@/lib/i18n/config";
import { loadMessages } from "@/lib/i18n/messages";
import { makeTranslator } from "@/lib/i18n/translator";
import fr from "@/messages/fr";

type Tree = { [k: string]: string | Tree };

const root = join(process.cwd(), "messages");
const read = (lang: string, ns: string): Tree => JSON.parse(readFileSync(join(root, lang, `${ns}.json`), "utf8"));

function flat(o: Tree, p = "", out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(o)) {
    const key = p ? `${p}.${k}` : k;
    if (typeof v === "string") out[key] = v;
    else flat(v, key, out);
  }
  return out;
}

/**
 * The shape of an ICU message: argument names with their type, plural/select option keys, and tags.
 * Honours ICU apostrophe quoting ('{literal}', '' for a quote) so quoted braces aren't read as arguments.
 */
export function icuShape(msg: string): string[] {
  const parts: string[] = [];
  let i = 0;
  const text = (stopAtClose: boolean): void => {
    while (i < msg.length) {
      const c = msg[i];
      if (c === "'") {
        if (msg[i + 1] === "'") { i += 2; continue; }
        if ("{}#|<".includes(msg[i + 1] ?? "")) {
          const end = msg.indexOf("'", i + 1);
          i = end === -1 ? msg.length : end + 1;
          continue;
        }
        i++;
        continue;
      }
      if (c === "}" && stopAtClose) return;
      if (c === "{") { i++; arg(); continue; }
      if (c === "<") {
        const m = /^<\/?([A-Za-z][\w-]*)\s*\/?>/.exec(msg.slice(i));
        if (m) { if (!m[0].startsWith("</")) parts.push(`tag:${m[1]}`); i += m[0].length; continue; }
      }
      i++;
    }
  };
  const arg = (): void => {
    const head = /^\s*([\w.]+)\s*(?:,\s*(\w+)\s*)?/.exec(msg.slice(i));
    if (!head) throw new Error(`Bad argument at ${i}: ${msg}`);
    i += head[0].length;
    const [, name, type = "string"] = head;
    if (["plural", "select", "selectordinal"].includes(type)) {
      i = msg.indexOf(",", i) + 1;
      const keys: string[] = [];
      for (;;) {
        const opt = /^\s*(offset:\d+\s*)?(=?[\w]+)\s*\{/.exec(msg.slice(i));
        if (!opt) break;
        keys.push(opt[2]);
        i += opt[0].length;
        text(true);
        i++; // option's closing brace
      }
      const close = msg.indexOf("}", i);
      i = close + 1;
      // French may add a CLDR category (e.g. "many"), so plural keys are compared as "English ⊆ French" below.
      parts.push(`${name}:${type}`, ...keys.map((k) => `${name}:${type}:${k}`));
      return;
    }
    // Simple argument, possibly with a style ("{at, date, short}"): skip to its closing brace.
    let depth = 1;
    while (i < msg.length && depth > 0) {
      if (msg[i] === "{") depth++;
      else if (msg[i] === "}") depth--;
      i++;
    }
    parts.push(`${name}:${type}`);
  };
  text(false);
  return [...new Set(parts)].sort();
}

const enNamespaces = readdirSync(join(root, "en")).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));

describe("French catalogue", () => {
  it("has a file and an index entry for every English namespace", () => {
    for (const ns of NAMESPACES) expect(enNamespaces).toContain(ns);
    for (const ns of NAMESPACES) expect(Object.keys(fr), ns).toContain(ns);
  });

  it.each(enNamespaces)("%s: every key, no stale keys, same ICU arguments", (ns) => {
    const en = flat(read("en", ns));
    const frNs = flat(read("fr", ns));
    expect(Object.keys(en).filter((k) => !(k in frNs)), "missing in fr").toEqual([]);
    expect(Object.keys(frNs).filter((k) => !(k in en)), "stale in fr").toEqual([]);
    const mismatches: string[] = [];
    for (const [k, enMsg] of Object.entries(en)) {
      const a = icuShape(enMsg);
      const b = icuShape(frNs[k]);
      const bSet = new Set(b);
      const ok = a.every((p) => bSet.has(p)) && b.every((p) => a.includes(p) || /:(plural|selectordinal):(zero|two|few|many)$/.test(p));
      if (!ok) mismatches.push(`${k}: en [${a.join(" ")}] fr [${b.join(" ")}]`);
    }
    expect(mismatches).toEqual([]);
  });

  it("never says agent in user-facing text", () => {
    const hits = enNamespaces.flatMap((ns) => Object.entries(flat(read("fr", ns))).filter(([, v]) => /\bagents?\b/i.test(v)).map(([k]) => `${ns}.${k}`));
    expect(hits).toEqual([]);
  });

  it("loads for the fr locale and formats plurals in French", async () => {
    const messages = await loadMessages("fr");
    const t = makeTranslator("common", "fr", messages);
    expect(t("actions.save")).toBe("Enregistrer les modifications");
    expect(t("count.items", { count: 0 })).toBe("Aucun élément");
    expect(t("count.items", { count: 1 })).toBe("1 élément");
    expect(t("count.items", { count: 3 })).toBe("3 éléments");
    const tasks = makeTranslator("tasks", "fr", messages);
    expect(tasks("playbooks.stepSummary", { count: 2, direction: "before", anchor: "ETD", hour: 9 })).toBe("2 jours avant ETD, à 9 h");
  });

  it("keeps the ICU shape checker honest", () => {
    expect(icuShape("{count, plural, one {# item} other {# items}}")).toEqual(["count:plural", "count:plural:one", "count:plural:other"]);
    expect(icuShape("Exactly one '{seq:N}', where N {n}")).toEqual(["n:string"]);
    expect(icuShape("Read <b>this</b> at {at, date, short}")).toEqual(["at:date", "tag:b"]);
  });
});
