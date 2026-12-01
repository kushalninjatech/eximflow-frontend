import { beforeEach, describe, expect, it } from "vitest";
import { toInput } from "..";
import * as m from "../mock";

beforeEach(() => m.resetRulePacksMock());

describe("rule packs mock", () => {
  it("lists country packs including the global default", () => {
    const packs = m.listPacks();
    expect(packs.map((p) => p.country.code)).toEqual(expect.arrayContaining(["_global", "IN", "EU", "US"]));
    const dg = packs.find((p) => p.id === "rp-dg-eu")!;
    expect(dg).toMatchObject({ rule_count: 8, version: "v3.2", next_version: "v3.3", pending_suggestions: 1, has_unpublished_changes: false });
  });

  it("accepting a suggestion adds the rule to the pack as a draft", () => {
    const s = m.acceptSuggestion("sug-dg-hamburg");
    expect(s.status).toBe("accepted");
    const pack = m.getPack("rp-dg-eu");
    const added = pack.rules.at(-1)!;
    expect(added).toMatchObject({ document: "Hamburg DG port notification", from_suggestion: true, draft: true });
    expect(pack).toMatchObject({ rule_count: 9, pending_suggestions: 0, has_unpublished_changes: true });
    expect(() => m.acceptSuggestion("sug-dg-hamburg")).toThrow(/already decided/);
  });

  it("accepting with edits uses the edited rule", () => {
    m.acceptSuggestion("sug-spices-sortex", { condition: "product = cumin", document: "Sortex cleaning report", issuer: "Supplier", lead_days: 4, anchor: "Stuffing date", if_missing: "warns" });
    expect(m.getPack("rp-spices-gcc").rules.at(-1)).toMatchObject({ condition: "product = cumin", lead_days: 4, if_missing: "warns" });
  });

  it("rejecting leaves the pack unchanged", () => {
    m.rejectSuggestion("sug-dg-hamburg");
    expect(m.getPack("rp-dg-eu")).toMatchObject({ rule_count: 8, pending_suggestions: 0, has_unpublished_changes: false });
  });

  it("edits are drafts until published, then the version bumps", () => {
    const pack = m.getPack("rp-eng-us");
    const rules = pack.rules.map(toInput);
    rules[0] = { ...rules[0], lead_days: 1 };
    const saved = m.updatePack("rp-eng-us", { rules, publish: false });
    expect(saved.rules[0].draft).toBe(true);
    expect(saved.has_unpublished_changes).toBe(true);
    const published = m.updatePack("rp-eng-us", { rules: saved.rules.map(toInput), publish: true });
    expect(published).toMatchObject({ version: "v2.4", has_unpublished_changes: false, kind_label: "Built-in · edited" });
  });

  it("rejects rules it can't evaluate", () => {
    const rules = m.getPack("rp-eng-us").rules.map(toInput);
    rules.push({ condition: "colour = red", document: "X", issuer: "You", lead_days: 0, anchor: "BL draft", if_missing: "blocks" });
    expect(() => m.updatePack("rp-eng-us", { rules, publish: false })).toThrow(/isn’t a field/);
  });

  it("previews the accepted rule on a matching sample", () => {
    m.acceptSuggestion("sug-dg-hamburg");
    const r = m.preview("rp-dg-eu", "EXP-0418", {});
    expect(r.required.map((x) => x.rule.document)).toContain("Hamburg DG port notification");
    expect(r.required).toHaveLength(7);
  });

  it("creates packs and adds library packs once", () => {
    const p = m.createPack({ name: "Rice → EU", country_code: "EU", description: "", scope: ["HS 1006"] });
    expect(p).toMatchObject({ kind: "custom", rule_count: 0, country: { code: "EU" } });
    m.addFromLibrary("lib-rice-gcc");
    expect(m.listLibrary().find((l) => l.id === "lib-rice-gcc")!.added).toBe(true);
    expect(() => m.addFromLibrary("lib-rice-gcc")).toThrow(/already/);
  });
});
