import { describe, expect, it } from "vitest";
import en from "@/messages/en";
import ar from "@/messages/ar";
import { NAMESPACES } from "@/lib/i18n/config";
import { makeTranslator } from "@/lib/i18n/translator";
import { loadMessages } from "@/lib/i18n/messages";

/**
 * The Arabic catalogue (wave F8) must carry every English key with the same ICU arguments, so no screen
 * falls back to English and no placeholder, plural or select goes missing in translation.
 */

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out[path] = v;
    else flatten(v, path, out);
  }
  return out;
}

/** What an ICU message needs from its caller: argument names with their kind, select options and tags. */
type Signature = { args: string[]; selects: Record<string, string[]>; plurals: Record<string, string[]>; tags: string[] };

/**
 * A small ICU MessageFormat reader (the parts next-intl uses): `{name}`, `{name, number|date|time, style}`,
 * `{name, plural|selectordinal|select, … {…}}`, `#`, `<tag>…</tag>` and apostrophe quoting.
 */
function signature(message: string): Signature {
  const args = new Set<string>();
  const selects: Record<string, Set<string>> = {};
  const plurals: Record<string, Set<string>> = {};
  const tags: string[] = [];
  let i = 0;

  const fail = (why: string): never => {
    throw new Error(`${why} at ${i} in: ${message}`);
  };

  function skipQuoted(inPlural: boolean) {
    // At an apostrophe. '' is a literal quote; '{ '} '# '< start a quoted run up to the next lone quote.
    if (message[i + 1] === "'") {
      i += 2;
      return;
    }
    const next = message[i + 1];
    if (next === "{" || next === "}" || next === "<" || (inPlural && next === "#")) {
      i += 1;
      while (i < message.length) {
        if (message[i] === "'") {
          if (message[i + 1] === "'") i += 2;
          else {
            i += 1;
            return;
          }
        } else i += 1;
      }
      return;
    }
    i += 1;
  }

  function readUntil(stops: string): string {
    const start = i;
    while (i < message.length && !stops.includes(message[i])) i += 1;
    return message.slice(start, i);
  }

  function skipSpace() {
    while (i < message.length && /\s/.test(message[i])) i += 1;
  }

  function parseArgument() {
    i += 1; // {
    const name = readUntil(",}").trim();
    if (!name) fail("empty argument");
    if (message[i] === "}") {
      i += 1;
      args.add(`${name}:arg`);
      return;
    }
    i += 1; // ,
    const type = readUntil(",}").trim();
    if (type === "plural" || type === "selectordinal" || type === "select") {
      args.add(`${name}:${type === "select" ? "select" : "plural"}`);
      const bucket = type === "select" ? (selects[name] ??= new Set()) : (plurals[name] ??= new Set());
      if (message[i] !== ",") fail(`${type} without options`);
      i += 1;
      skipSpace();
      if (message.startsWith("offset:", i)) {
        i += 7;
        readUntil(" \t\n{");
      }
      for (;;) {
        skipSpace();
        if (message[i] === "}") {
          i += 1;
          return;
        }
        const key = readUntil(" \t\n{").trim();
        skipSpace();
        if (!key || message[i] !== "{") fail(`bad ${type} option`);
        bucket.add(key);
        i += 1;
        parseMessage(type !== "select", true);
      }
    }
    if (type !== "number" && type !== "date" && type !== "time") fail(`unknown type ${type}`);
    args.add(`${name}:${type}`);
    let depth = 1;
    while (i < message.length && depth > 0) {
      if (message[i] === "{") depth += 1;
      else if (message[i] === "}") depth -= 1;
      i += 1;
    }
  }

  function parseMessage(inPlural: boolean, nested: boolean) {
    while (i < message.length) {
      const c = message[i];
      if (c === "'") skipQuoted(inPlural);
      else if (c === "{") parseArgument();
      else if (c === "}") {
        if (!nested) fail("unbalanced }");
        i += 1;
        return;
      } else if (c === "<") {
        const m = /^<(\/?)([A-Za-z][\w-]*)>/.exec(message.slice(i));
        if (m) {
          if (!m[1]) tags.push(m[2]);
          i += m[0].length;
        } else i += 1;
      } else i += 1;
    }
    if (nested) fail("unclosed {");
  }

  parseMessage(false, false);
  const sorted = (s: Record<string, Set<string>>) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, [...v].sort()]));
  return { args: [...args].sort(), selects: sorted(selects), plurals: sorted(plurals), tags: tags.sort() };
}

const PLURAL_CATEGORIES = new Set(["zero", "one", "two", "few", "many", "other"]);

const enTrees = en as unknown as Record<string, Tree>;
const arTrees = ar as unknown as Record<string, Tree>;

describe("Arabic catalogue", () => {
  it("has a file for every namespace", () => {
    expect(Object.keys(arTrees).sort()).toEqual([...NAMESPACES].sort());
  });

  it.each([...NAMESPACES])("%s: every English key is translated with the same ICU arguments", (ns) => {
    const source = flatten(enTrees[ns] ?? {});
    const target = flatten(arTrees[ns] ?? {});
    const missing = Object.keys(source).filter((k) => typeof target[k] !== "string");
    expect(missing, `${ns}: keys missing in messages/ar/${ns}.json`).toEqual([]);

    const problems: string[] = [];
    for (const [key, english] of Object.entries(source)) {
      const arabic = target[key];
      let a: Signature;
      let b: Signature;
      try {
        a = signature(english);
      } catch {
        continue; // English that isn't ICU-shaped is checked by its own module.
      }
      try {
        b = signature(arabic);
      } catch (e) {
        problems.push(`${key}: ${(e as Error).message}`);
        continue;
      }
      if (a.args.join() !== b.args.join()) problems.push(`${key}: arguments ${a.args.join()} ≠ ${b.args.join()}`);
      for (const [name, options] of Object.entries(a.selects)) {
        if ((b.selects[name] ?? []).join() !== options.join()) problems.push(`${key}: select ${name} options differ`);
      }
      for (const [name, options] of Object.entries(a.plurals)) {
        const got = b.plurals[name] ?? [];
        if (!got.includes("other")) problems.push(`${key}: plural ${name} has no "other"`);
        for (const o of options) if (o.startsWith("=") && !got.includes(o)) problems.push(`${key}: plural ${name} lost ${o}`);
        for (const o of got) if (!o.startsWith("=") && !PLURAL_CATEGORIES.has(o)) problems.push(`${key}: plural ${name} has unknown category ${o}`);
      }
      if (a.tags.join() !== b.tags.join()) problems.push(`${key}: rich-text tags differ`);
      for (const name of ["Purser", "EximFlow"]) if (english.includes(name) && !arabic.includes(name)) problems.push(`${key}: keeps the name ${name}`);
      // Voice rule: never call the AI (or anything) an agent.
      if (/وكيل|وكلاء/.test(arabic)) problems.push(`${key}: uses the word for "agent"`);
    }
    expect(problems).toEqual([]);
  });

  it("formats Arabic plurals with all six categories", () => {
    const t = makeTranslator("ui", "ar", { ...enTrees, ui: arTrees.ui } as never);
    const fields = (count: number) => t("ai.draft.apply", { count });
    expect(fields(0)).toBe("اختر الحقول المراد استخدامها");
    expect(fields(1)).toBe("استخدم حقلًا واحدًا");
    expect(fields(2)).toBe("استخدم حقلين");
    expect(fields(3)).toMatch(/حقول$/);
    expect(fields(11)).toMatch(/حقلًا$/);
    expect(fields(100)).toMatch(/حقل$/);
  });

  it("loads for the ar locale with English underneath", async () => {
    const messages = await loadMessages("ar");
    expect(messages.common.actions.save).toBe("احفظ التغييرات");
    expect(messages.shell.nav.shipments).toBe("الشحنات");
  });

  it("reads ICU the way next-intl does", () => {
    expect(signature("{count, plural, =0 {None} one {# item} other {# items}}").plurals).toEqual({ count: ["=0", "one", "other"] });
    expect(signature("Exactly one '{seq:N}' here, {n} times").args).toEqual(["n:arg"]);
    expect(signature("{d}{today, select, yes {, today} other {}}").selects).toEqual({ today: ["other", "yes"] });
    expect(() => signature("{count, plural, one {x}")).toThrow();
  });
});

describe("Arabic numbers in messages", () => {
  it("keeps Western digits so counts match amounts formatted by lib/format", () => {
    const t = makeTranslator("common", "ar", { ...enTrees, common: arTrees.common } as never);
    expect(t("count.items", { count: 12 })).toBe("12 عنصرًا");
  });
});

describe("dates inside right-to-left text", () => {
  it("isolates left-to-right dates when the UI is Arabic, and leaves English untouched", async () => {
    const { formatDateTime, formatRelative } = await import("@/lib/format");
    const { setLocaleContext, resetLocaleContext } = await import("@/lib/locale-context");
    const iso = "2026-12-02T18:30:00Z";
    expect(formatDateTime(iso)).not.toMatch(/[⁦⁨⁩]/);
    setLocaleContext({ uiLocale: "ar" });
    try {
      // lib/format isolates with FIRST STRONG ISOLATE (resolves to left-to-right for these values).
      expect(formatDateTime(iso)).toMatch(/^[⁦⁨].*⁩$/);
      expect(formatRelative(Date.now() + 3 * 3_600_000)).toMatch(/^[⁦⁨].*⁩$/);
    } finally {
      resetLocaleContext();
    }
  });
});
