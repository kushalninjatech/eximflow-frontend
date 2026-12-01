import { beforeEach, describe, expect, it } from "vitest";
import { etagOf } from "@/lib/api/core";
import { fixtureId, resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { copyOfBuiltin, documentTemplatesMock as m, parseLetterhead, sourceProblem, templateRows, variantFromName } from "@/lib/api/document-templates";

beforeEach(() => resetSetupMocks());

describe("document template logic", () => {
  it("checks template structure", () => {
    expect(sourceProblem("<p>{{ buyer.name }}</p>")).toBeNull();
    expect(sourceProblem("<p>{{ buyer.name </p>")).toMatch(/isn't closed/);
    expect(sourceProblem("{% if x %}a{% endfor %}")).toMatch(/doesn't match/);
    expect(sourceProblem("{% for l in lines %}a")).toMatch(/never closed/);
    expect(sourceProblem("  ")).toMatch(/empty/);
  });
  it("makes variant keys and letterhead lines", () => {
    expect(variantFromName("Buyer: Hanseatic Chemie GmbH")).toBe("buyer-hanseatic-chemie-gmbh");
    expect(variantFromName("São Paulo — açaí")).toBe("sao-paulo-acai");
    expect(parseLetterhead(" A \n\nB\n")).toEqual({ lines: ["A", "B"], error: null });
  });
  it("builds one row per document type with the template in use", async () => {
    const rows = templateRows((await m.list()).items, await m.builtins());
    const pi = rows.find((r) => r.type === "PI")!;
    expect(pi.active?.name).toBe("Meridian proforma");
    expect(pi.variants.map((v) => v.variant)).toEqual(["latam"]);
    const vgm = rows.find((r) => r.type === "VGM")!;
    expect(vgm.active).toBeNull();
    expect(vgm.builtin?.ref).toBe("builtin:vgm:standard:en");
    expect(rows.find((r) => r.type === "CI")!.variants.map((v) => v.variant)).toEqual(["hanseatic-chemie"]);
  });
});

describe("document templates mock adapter", () => {
  it("copies a built-in and makes it the default for its type and language", async () => {
    const b = (await m.builtins()).find((x) => x.document_type_code === "VGM")!;
    const t = await m.create({ ...copyOfBuiltin(b, "Meridian VGM"), variant: "standard", is_default: true });
    expect(t).toMatchObject({ is_default: true, version: 1 });
    expect((await fails(m.create({ ...copyOfBuiltin(b), variant: "standard" }))).code).toBe("template_exists");
  });
  it("switching the default clears the old one; archive and restore", async () => {
    const ci2 = await m.get(fixtureId(45, 5));
    await m.update(ci2.id, { is_default: true }, etagOf(ci2));
    const list = (await m.list({ type: "CI" })).items;
    expect(list.filter((t) => t.is_default).map((t) => t.id)).toEqual([ci2.id]);
    const old = await m.get(fixtureId(45, 6));
    expect((await m.restore(old.id)).archived_at).toBeNull();
  });
  it("refuses broken sources and renders previews with letterhead and sample data", async () => {
    const t = await m.get(fixtureId(45, 1));
    expect((await fails(m.update(t.id, { source: "{% if a %}" }, etagOf(t)))).code).toBe("template_invalid");
    const html = await m.preview({ document_type_code: "PI", source: "{% for line in letterhead %}<b>{{ line }}</b>{% endfor %}<p>{{ buyer.name }} {{ nope.x }}</p>", letterhead_lines: ["Meridian"] });
    expect(html).toBe("<b>Meridian</b><p>Hanseatic Chemie GmbH [missing: nope.x]</p>");
    setMockActor({ role: "operations" });
    expect((await fails(m.archive(t.id, etagOf(t)))).status).toBe(403);
  });
});
