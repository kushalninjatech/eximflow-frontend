import { describe, expect, it } from "vitest";
import {
  addBlock,
  availableKinds,
  BLOCK_KINDS,
  canHideItem,
  canRemoveBlock,
  defaultLayout,
  layoutSource,
  layoutWords,
  moveBlock,
  moveLayoutItem,
  newBlock,
  nextBlockId,
  normalizeLayout,
  readLayout,
  relabel,
  removeBlock,
  requiredItems,
  updateBlock,
  type Layout,
} from "../logic/layout";
import { renderTemplate, validateTemplate } from "../logic/templates";
import { sampleContext, templateView } from "../mock/compose";
import { SHIPMENTS } from "../mock/world";
import type { ComposeDocType } from "../types";

const sample = (type: ComposeDocType) => templateView(sampleContext(type, SHIPMENTS[0])) as Record<string, unknown>;

describe("defaultLayout", () => {
  it.each(["CI", "PI", "PL", "QUOTATION", "COO", "SI", "VGM", "LC_COVER"] as ComposeDocType[])("writes a source the API accepts for %s", (type) => {
    const src = layoutSource(defaultLayout(type, "en"));
    const check = validateTemplate(type, src, sample(type));
    expect(check.error).toBeUndefined();
    expect(check.ok).toBe(true);
  });

  it("prices invoices and packs packing lists", () => {
    const ci = defaultLayout("CI", "en");
    const pl = defaultLayout("PL", "en");
    expect(ci.blocks.map((b) => b.kind)).toContain("totals");
    expect(ci.blocks.map((b) => b.kind)).toContain("declaration");
    expect(pl.blocks.map((b) => b.kind)).toContain("packing");
    expect(pl.blocks.find((b) => b.kind === "lines")!.items!.filter((i) => i.on).map((i) => i.key)).toEqual(["description", "marks", "packages_count", "net_weight", "gross_weight"]);
  });

  it("words the page in the template's language, English where a word is missing", () => {
    const de = defaultLayout("CI", "de");
    expect(de.blocks.find((b) => b.kind === "parties")!.items![1].label).toBe("Käufer");
    expect(layoutWords("pt-BR").buyer).toBe("Comprador");
    expect(layoutWords("sw").buyer).toBe("Buyer");
  });

  it("prints right to left for Arabic", () => {
    expect(layoutSource(defaultLayout("CI", "ar"))).toContain('dir="rtl"');
  });
});

describe("layoutSource and readLayout", () => {
  it("round-trips: the designer opens what it saved", () => {
    const l = defaultLayout("CI", "es");
    const read = readLayout(layoutSource(l));
    expect(read).toEqual({ state: "layout", layout: l });
  });

  it("notices a hand edit after the designer saved", () => {
    const src = layoutSource(defaultLayout("CI", "en")).replace("</article>", "<p>extra</p></article>");
    expect(readLayout(src).state).toBe("edited");
  });

  it("reads a hand-written or standard template as having no layout", () => {
    expect(readLayout("<h1>{{ title }}</h1>")).toEqual({ state: "none" });
    expect(readLayout("<!-- eximflow-layout:v1 !!! -->\n<h1/>")).toEqual({ state: "none" });
    expect(readLayout("<!-- eximflow-layout:v1 bm90IGpzb24= -->\n<h1/>")).toEqual({ state: "none" });
  });

  it("keeps typed text inert: no markup, no template tags", () => {
    let l = defaultLayout("CI", "en");
    const decl = l.blocks.find((b) => b.kind === "declaration")!;
    l = updateBlock(l, decl.id, { text: "<script>x</script> {{ seller.tax_ids }} {% for a in b %}\n\nSecond" });
    const src = layoutSource(l);
    expect(src).not.toContain("<script>");
    expect(src).not.toContain("{{ seller.tax_ids }}");
    const { html } = renderTemplate(src, sample("CI"));
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&#123;&#123; seller.tax_ids &#125;&#125;");
    expect(html).toContain("<p>Second</p>");
  });

  it("prints optional values only when there is one", () => {
    const l: Layout = { v: 1, lang: "en", blocks: [newBlock("references", "en", "b1")] };
    const scope = { references: { shipment: "EXP-1", order: null, pi: null, buyer_po: "PO-9", lc: null } };
    const { html } = renderTemplate(layoutSource(l), scope);
    expect(html).toContain("EXP-1");
    expect(html).toContain("PO-9");
    expect(html).not.toContain("Letter of credit");
  });

  it("orders table columns as laid out", () => {
    let l = defaultLayout("CI", "en");
    const lines = l.blocks.find((b) => b.kind === "lines")!;
    l = updateBlock(l, lines.id, { items: moveLayoutItem(lines.items!, 4, 0) });
    const src = layoutSource(l);
    expect(src.indexOf(">Amount</th>")).toBeLessThan(src.indexOf(">Description</th>"));
  });
});

describe("normalizeLayout", () => {
  it("drops unknown kinds, duplicate unique blocks, bad ids and unknown items; fills the rest", () => {
    const l = normalizeLayout({
      v: 1,
      lang: "fr",
      blocks: [
        { id: "b1", kind: "title", align: "sideways", text: 5 },
        { id: "b2", kind: "title" },
        { id: "x", kind: "meta" },
        { id: "b3", kind: "hack" },
        { id: "b4", kind: "meta", items: [{ key: "date", label: "Le", on: true }, { key: "evil", on: true }] },
        { id: "b5", kind: "parties", columns: 9 },
      ],
    })!;
    expect(l.lang).toBe("fr");
    expect(l.blocks.map((b) => b.id)).toEqual(["b1", "b4", "b5"]);
    expect(l.blocks[0]).toEqual({ id: "b1", kind: "title", align: "start", text: "" });
    expect(l.blocks[1].items).toEqual([
      { key: "date", label: "Le", on: true },
      { key: "number", label: "Numéro", on: false },
    ]);
    expect(l.blocks[2].columns).toBe(2);
    expect(normalizeLayout({ v: 2, blocks: [] })).toBeNull();
    expect(normalizeLayout(null)).toBeNull();
  });
});

describe("edits", () => {
  it("adds after a position with the next id, moves and removes", () => {
    const l = defaultLayout("CI", "en");
    expect(nextBlockId(l)).toBe(`b${l.blocks.length + 1}`);
    const { layout: added, id } = addBlock(l, "note", 1);
    expect(added.blocks[1]).toMatchObject({ id, kind: "note" });
    const moved = moveBlock(added, 1, added.blocks.length - 1);
    expect(moved.blocks.at(-1)!.id).toBe(id);
    expect(removeBlock(moved, id).blocks).toHaveLength(l.blocks.length);
    expect(moveBlock(l, 99, 0)).toBe(l);
  });

  it("offers each unique block once; notes any number of times", () => {
    const l = defaultLayout("CI", "en");
    const kinds = availableKinds(l);
    expect(kinds).not.toContain("parties");
    expect(kinds).toContain("note");
    expect(kinds).toContain("footer");
    expect(availableKinds({ v: 1, lang: "en", blocks: [] })).toEqual(BLOCK_KINDS);
  });

  it("keeps what an invoice must print on the page", () => {
    expect([...requiredItems("CI")].sort()).toEqual(["meta.date", "meta.number", "parties.buyer", "totals.total"]);
    expect([...requiredItems("PL")]).toContain("packing.packages");
    expect(requiredItems("COO").size).toBe(0);
    const ci = defaultLayout("CI", "en");
    expect(canRemoveBlock(ci.blocks.find((b) => b.kind === "totals")!, "CI")).toEqual({ ok: false, item: "total" });
    expect(canRemoveBlock(ci.blocks.find((b) => b.kind === "terms")!, "CI")).toEqual({ ok: true });
    expect(canHideItem("parties", "buyer", "CI")).toBe(false);
    expect(canHideItem("parties", "notify", "CI")).toBe(true);
  });

  it("re-words for another language but keeps customised text", () => {
    let l = defaultLayout("CI", "en");
    const parties = l.blocks.find((b) => b.kind === "parties")!;
    l = updateBlock(l, parties.id, { items: parties.items!.map((i) => (i.key === "seller" ? { ...i, label: "Exporter" } : i)) });
    const es = relabel(l, "es");
    const items = es.blocks.find((b) => b.kind === "parties")!.items!;
    expect(es.lang).toBe("es");
    expect(items.find((i) => i.key === "seller")!.label).toBe("Exporter");
    expect(items.find((i) => i.key === "buyer")!.label).toBe("Comprador");
  });
});
