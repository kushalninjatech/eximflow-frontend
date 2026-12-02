import { beforeEach, describe, expect, it } from "vitest";
import { etagOf } from "@/lib/api/core";
import { fixtureId, resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { conditionSummary, diffVersions, findDependencyCycle, hsMatches, matchConditions, packProblems, packState, requiredDocuments, ruleErrors, ruleKeyFrom, rulePacksMock as m, snapshotOf, suggestionConfidence, suggestionEffect, type ShipmentFacts } from "@/lib/api/rule-packs";

beforeEach(() => resetSetupMocks());

const toHamburg: ShipmentFacts = { origin_country: "IN", destination_country: "DE", trade_direction: "export", transport_mode: "sea", incoterm: "CIF", hs_codes: ["291631"], product_categories: ["chemicals"], product_flags: [], packing_materials: ["wood"], payment_method: "lc_sight", preference_claimed: false };

describe("rules engine", () => {
  it("matches HS prefixes and ranges", () => {
    expect(hsMatches("291631", "29")).toBe(true);
    expect(hsMatches("291631", "2901-2942")).toBe(true);
    expect(hsMatches("3004", "2901-2942")).toBe(false);
    expect(hsMatches("29", "2916")).toBe(false);
  });
  it("explains matches and misses", () => {
    expect(matchConditions({ destination_regions: ["EU"], incoterms: ["CIF"] }, toHamburg)).toEqual(["Destination DE is in EU", "Incoterm CIF"]);
    expect(matchConditions({ destination_countries: ["US"] }, toHamburg)).toBeNull();
    expect(matchConditions({ lc_present: true }, toHamburg)).toEqual(["Under a letter of credit"]);
    expect(matchConditions({}, toHamburg)).toEqual(["Always"]);
  });
  it("finds dependency loops and duplicate keys", () => {
    expect(findDependencyCycle([{ document_type_code: "BL", depends_on_type_code: "SI" }, { document_type_code: "SI", depends_on_type_code: "BL" }])).toEqual(["BL", "SI", "BL"]);
    expect(packProblems([{ rule_key: "a", name: "A", document_type_code: "CI", needed_by_stage: "docs", provider: "seller" }, { rule_key: "a", name: "B", document_type_code: "PL", needed_by_stage: "docs", provider: "seller" }], [{ document_type_code: "CI", depends_on_type_code: "CI" }])).toEqual(["Two rules use the same key: a.", "A document can't depend on itself: CI."]);
  });
  it("computes the documents a lane needs in dependency order", async () => {
    const packs = (await Promise.all((await m.list()).items.map((p) => m.get(p.id)))).map((p) => snapshotOf(p)!).filter(Boolean);
    const docs = requiredDocuments(toHamburg, packs);
    const codes = docs.map((d) => d.document_type_code);
    expect(codes).toEqual(expect.arrayContaining(["CI", "PL", "SI", "BL", "VGM", "INS", "LC_DOCS", "ISPM15", "SB", "ARE1", "ENS", "REACH", "COA"]));
    expect(codes).not.toContain("ISF");
    expect(codes).not.toContain("DGD");
    expect(codes.indexOf("SI")).toBeLessThan(codes.indexOf("BL"));
    expect(codes.indexOf("BL")).toBeLessThan(codes.indexOf("LC_DOCS"));
    const sb = docs.find((d) => d.document_type_code === "SB")!;
    expect(sb).toMatchObject({ provider: "broker", needed_by_stage: "customs" });
    expect(sb.reasons[0].matched).toEqual(["Origin IN", "Export shipment"]);
    expect(docs.find((d) => d.document_type_code === "ARE1")!.level).toBe("conditional");
  });
});

describe("rule pack helpers", () => {
  it("summarises conditions, makes keys, checks rules", () => {
    expect(conditionSummary({ trade_directions: ["export"], destination_regions: ["EU"], hs_prefixes: ["29"], incoterms: ["CIF", "CFR"] })).toBe("Export · To EU · HS 29 · CIF, CFR");
    expect(conditionSummary(undefined)).toBe("Every shipment");
    expect(ruleKeyFrom("Phyto for Việt Nam", ["phyto_for_viet_nam"])).toBe("phyto_for_viet_nam_2");
    expect(Object.keys(ruleErrors({ name: "", rule_key: "Bad Key", document_type_code: "ci" })).sort()).toEqual(["document_type_code", "name", "needed_by_stage", "provider", "rule_key"]);
  });
  it("diffs a draft against the published version", async () => {
    const p = await m.get(fixtureId(47, 5));
    expect(packState(p)).toBe("published_with_draft");
    const d = diffVersions(p.published!.rules, p.draft!.rules);
    expect(d.added.map((r) => r.rule_key)).toEqual(["health_food_grade"]);
    expect(d.changed[0].fields).toEqual(["lead_time_days"]);
    expect(d.removed).toEqual([]);
  });
});

describe("rule packs mock adapter", () => {
  it("creates, drafts and publishes with version checks", async () => {
    const p = await m.create({ code: "meridian.vn", name: "Vietnam lanes", jurisdiction: "VN" });
    expect(packState(p)).toBe("draft_only");
    const rule = { rule_key: "vn_phyto", name: "Phyto for wood", document_type_code: "PHYTO", needed_by_stage: "customs" as const, provider: "authority" as const, conditions: { packing_materials: ["wood" as const] } };
    const d = await m.update(p.id, { name: p.name, jurisdiction: "VN", rules: [rule] }, etagOf(p));
    expect((await fails(m.update(p.id, { name: p.name, jurisdiction: "VN", rules: [] }, etagOf(p)))).status).toBe(412);
    const pub = await m.publish(p.id, "First version", etagOf(d));
    expect(pub).toMatchObject({ published_version_no: 1, draft: null });
    expect((await fails(m.publish(p.id, null, etagOf(pub)))).code).toBe("nothing_to_publish");
    expect((await fails(m.create({ code: "meridian.vn", name: "x", jurisdiction: "VN" }))).status).toBe(409);
    expect((await fails(m.update(pub.id, { name: "x", jurisdiction: "XX1", rules: [rule, rule] }, etagOf(pub)))).status).toBe(422);
  });
  it("archives and restores; previews with published packs", async () => {
    const p = await m.get(fixtureId(47, 4));
    await m.archive(p.id, etagOf(p));
    expect((await m.list()).items.some((x) => x.code === "us.import")).toBe(false);
    const toNewYork = await m.preview({ ...toHamburg, destination_country: "US" });
    expect(toNewYork.documents.map((d) => d.document_type_code)).not.toContain("ISF");
    await m.restore(p.id);
    expect((await m.preview({ ...toHamburg, destination_country: "US" })).documents.map((d) => d.document_type_code)).toContain("ISF");
  });
  it("installs only missing starter packs", async () => {
    expect(await m.installStarter()).toEqual([]);
    const eu = await m.get(fixtureId(47, 3));
    await m.archive(eu.id, etagOf(eu));
    expect((await m.installStarter()).map((p) => p.code)).toEqual(["eu.import"]);
  });
  it("accepts a suggestion into the pack's draft and refuses deciding twice", async () => {
    const s = await m.suggestion(fixtureId(48, 1));
    expect(suggestionConfidence(s)).toBe(87);
    const target = await m.get(fixtureId(47, 1));
    expect(suggestionEffect(s, target)).toBe("adds");
    const accepted = await m.acceptSuggestion(s.id, { note: "Seen twice in Saigon" });
    expect(accepted.status).toBe("accepted");
    const after = await m.get(fixtureId(47, 1));
    expect(after.draft?.rules.map((r) => r.rule_key)).toContain("vn_phyto_wood");
    expect(after.published?.rules.map((r) => r.rule_key)).not.toContain("vn_phyto_wood");
    expect((await fails(m.acceptSuggestion(s.id, {}))).status).toBe(409);
    expect((await fails(m.acceptSuggestion(fixtureId(48, 2), {}))).code).toBe("rule_pack_required");
    expect((await fails(m.rejectSuggestion(fixtureId(48, 2), " "))).status).toBe(422);
    expect((await m.rejectSuggestion(fixtureId(48, 2), "Brazil dropped the requirement")).status).toBe("rejected");
    expect((await m.suggestions({ status: "proposed" })).items).toHaveLength(0);
  });
  it("toggles document checks; needs settings:manage", async () => {
    const r = (await m.checkRules()).find((x) => x.rule_key === "hs_presence")!;
    expect((await m.updateCheckRule(r.id, { is_active: true, severity: "warning" }, etagOf(r))).is_active).toBe(true);
    setMockActor({ role: "operations" });
    expect((await fails(m.updateCheckRule(r.id, { is_active: false }, etagOf({ version: 2 })))).status).toBe(403);
  });
});
