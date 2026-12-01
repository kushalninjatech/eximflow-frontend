import { describe, expect, it } from "vitest";
import { DOC_LANGS, docContext, keyPaths, PRINT_CATALOGUES } from "../i18n";
import { PACK_RULES } from "../packs";
import { PRINT_KINDS } from "../types";

const en = PRINT_CATALOGUES.en as Record<string, unknown>;
const docKeys = keyPaths(en).filter((k) => !k.startsWith("ui."));

function lookup(m: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), m);
}

function args(s: string): string[] {
  return [...s.matchAll(/\{([A-Za-z_]\w*)\s*[,}]/g)].map((m) => m[1]).sort();
}

describe("document catalogues", () => {
  it.each(DOC_LANGS.filter((l) => l !== "en"))("%s has every document key with the same placeholders", (lang) => {
    const m = PRINT_CATALOGUES[lang] as Record<string, unknown>;
    const missing = docKeys.filter((k) => typeof lookup(m, k) !== "string");
    expect(missing).toEqual([]);
    for (const k of docKeys) expect(args(lookup(m, k) as string), `${lang} ${k}`).toEqual(args(lookup(en, k) as string));
  });

  it("names every kind in every language", () => {
    for (const lang of DOC_LANGS) {
      const ctx = docContext(lang);
      for (const kind of PRINT_KINDS) expect(ctx.t(`kinds.${kind}`)).not.toBe(kind);
    }
  });

  it("has wording for every pack declaration", () => {
    const codes = Object.values(PACK_RULES).flatMap((p) => p.declarations.map((d) => d.code));
    for (const code of codes) expect(typeof lookup(en, `decl.${code}`), code).toBe("string");
  });

  it("formats ICU plurals and placeholders in the document language", () => {
    expect(docContext("en").t("doc.page", { page: 2, pages: 3 })).toBe("Page 2 of 3");
    expect(docContext("de").t("doc.pl.packagesTotal", { count: 212 })).toBe("212 Packstücke");
    expect(docContext("fr").t("doc.page", { page: 1, pages: 4 })).toBe("Page 1 sur 4");
    expect(docContext("ar").t("doc.pl.packagesTotal", { count: 2 })).toBe("طردان");
    expect(docContext("zh").t("doc.page", { page: 1, pages: 2 })).toBe("第 1 页，共 2 页");
  });

  it("formats numbers, dates and countries for the document", () => {
    const de = docContext("de");
    expect(de.amount("1234567.5", "EUR")).toBe("1.234.567,50");
    expect(de.country("IN")).toBe("Indien");
    expect(docContext("ar").dir).toBe("rtl");
    expect(docContext("ar").amount("1234.5", "USD")).toMatch(/^1.?234.50$/);
    expect(docContext("en").qty({ value: "18.400", unit: "MT" })).toBe("18.400 MT");
    expect(de.kg("760.000")).toBe("760,00");
    expect(de.kg("612.125")).toBe("612,125");
    expect(docContext("en").kg("38420.5")).toBe("38,420.50");
    expect(docContext("es").date("2026-12-02", "long")).toBe("2 de diciembre de 2026");
  });
});
