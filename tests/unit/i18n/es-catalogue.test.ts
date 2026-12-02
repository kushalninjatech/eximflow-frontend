/**
 * Spanish catalogue (wave F8): every English key exists in Spanish with the same ICU arguments (name and
 * type) and rich-text tags, every message parses, and no stale keys remain that English no longer has.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NAMESPACES } from "@/lib/i18n/config";
import { loadMessages } from "@/lib/i18n/messages";
import { makeTranslator } from "@/lib/i18n/translator";
import es from "@/messages/es";
import { flatten, icuShape, parity, type Tree } from "./icu";

const root = join(process.cwd(), "messages");
const read = (lang: string, ns: string): Tree => JSON.parse(readFileSync(join(root, lang, `${ns}.json`), "utf8"));

describe("ICU shape reader", () => {
  it("lists arguments, nested plural/select options and tags", () => {
    expect(icuShape("{count, plural, one {# day {direction, select, before {before} other {after}}} other {# days}} {anchor}").args).toEqual([
      "anchor:",
      "count:plural",
      "direction:select",
    ]);
    expect(icuShape("Try again in <seconds></seconds> s.").tags).toEqual(["seconds"]);
  });
  it("honours apostrophe quoting so literal braces aren't arguments", () => {
    expect(icuShape("Exactly one '{seq:N}', where N is the width").args).toEqual([]);
    expect(icuShape("'{%' {tag} '%}' is never closed.").args).toEqual(["tag:"]);
    expect(icuShape("Don't stop {name}").args).toEqual(["name:"]);
  });
  it("reports broken messages", () => {
    expect(icuShape("{count, plural, one {# item}}").error).toMatch(/other/);
    expect(icuShape("Hello {name").error).toBeTruthy();
  });
});

describe("Spanish catalogue", () => {
  it("is registered for every namespace", () => {
    expect(Object.keys(es).sort()).toEqual([...NAMESPACES].sort());
  });

  for (const ns of NAMESPACES) {
    it(`${ns}: every English key, same ICU arguments and tags`, () => {
      expect(parity(read("en", ns), read("es", ns))).toEqual([]);
    });
  }

  it("never says the word for agent (AI is never a person)", () => {
    const hits: string[] = [];
    for (const ns of NAMESPACES)
      for (const [key, msg] of flatten(read("es", ns))) if (/\bagentes?\b/i.test(msg)) hits.push(`${ns}.${key}`);
    expect(hits).toEqual([]);
  });

  it("keeps the product names", () => {
    const shell = flatten(read("es", "shell"));
    expect(shell.get("topbar.askPurser")).toContain("Purser");
    expect(shell.get("brand.home")).toContain("EximFlow");
  });

  it("loads with English fallback and renders Spanish plurals", async () => {
    const messages = await loadMessages("es");
    const t = makeTranslator("common", "es", messages);
    expect(t("actions.save")).toBe("Guardar cambios");
    expect(t("count.items", { count: 0 })).toBe("Ningún elemento");
    expect(t("count.items", { count: 1 })).toBe("1 elemento");
    expect(t("count.items", { count: 3 })).toBe("3 elementos");
  });
});
