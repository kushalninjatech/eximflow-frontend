import { describe, expect, it } from "vitest";
import { toPlain } from "../decimal";
import {
  casCheckDigit,
  checkConversions,
  checkDangerousGoods,
  checkPacking,
  checkProductDraft,
  dgSummaryParts,
  formatHs,
  hs6Differs,
  hsChapter,
  nextVariantSku,
  normalizeCas,
  planPacking,
  productGroupKey,
  productGuards,
  productPatch,
  rederiveWeights,
  resolveWeights,
  toProductRow,
  UnitConverter,
  unitFacts,
  validateCas,
  volumeCbm,
} from "../logic";
import { UNITS } from "../reference";
import { productFixtures } from "../fixtures";

const FACTS = unitFacts(UNITS);

describe("CAS numbers", () => {
  it("computes the published check digit (107-07-3)", () => {
    expect(casCheckDigit("10707")).toBe(3);
    expect(validateCas("107-07-3")).toEqual({ ok: true, value: "107-07-3" });
  });

  it("normalises spaces and prefixes and refuses misplaced hyphens", () => {
    expect(normalizeCas("CAS 7732 18 5")).toBe("7732-18-5");
    expect(normalizeCas("7732185")).toBe("7732-18-5");
    expect(normalizeCas("773-218-5")).toBeNull();
  });

  it("reports a wrong check digit with expected and actual", () => {
    const r = validateCas("67-63-1");
    expect(r).toEqual({ ok: false, issue: { code: "cas_check_digit", field: "cas_number", params: { expected: "0", actual: "1" } } });
    expect(validateCas("12-34")).toMatchObject({ ok: false, issue: { code: "cas_format" } });
  });
});

describe("HS codes", () => {
  it("formats and splits codes", () => {
    expect(formatHs("84713000")).toBe("8471.30.00");
    expect(formatHs("8471300010")).toBe("8471.30.00.10");
    expect(hsChapter("0904.11.10")).toBe("09");
  });

  it("warns when a national code doesn't start with the product's HS6", () => {
    expect(hs6Differs("29051220", "290512")).toBe(false);
    expect(hs6Differs("2905.12.20", "29051220")).toBe(false);
    expect(hs6Differs("29152100", "29051220")).toBe(true);
    expect(hs6Differs("29152100", null)).toBe(false);
  });
});

describe("unit conversion", () => {
  it("converts through typed and SI factors", () => {
    const c = UnitConverter.of("KGM", [{ unit: "XBG", factor: "25" }], FACTS);
    expect(toPlain(c.convert("2", "TNE", "KGM")!)).toBe("2000");
    expect(toPlain(c.convert("40", "XBG", "TNE")!)).toBe("1");
    expect(toPlain(c.convert("1", "LBR", "KGM")!)).toBe("0.45359237");
    expect(c.convert("1", "LTR", "KGM")).toBeNull();
  });

  it("reaches a fixed unit through a typed one of its kind", () => {
    // Pieces as base; 1 kg = 2 pieces, so 1 t = 2000 pieces.
    const c = UnitConverter.of("C62", [{ unit: "KGM", factor: "2" }], FACTS);
    expect(toPlain(c.factor("TNE")!)).toBe("2000");
  });

  it("checks conversions like the API", () => {
    const { conversions, issues } = checkConversions(
      "KGM",
      [
        { unit: "XBG", factor: "25" },
        { unit: "TNE", factor: null },
        { unit: "GRM", factor: "0.002" },
        { unit: "KGM", factor: "1" },
        { unit: "XDR" },
        { unit: "ZZZ", factor: "1" },
        { unit: "XBG", factor: "25" },
      ],
      FACTS,
    );
    expect(toPlain(conversions.get("TNE")!)).toBe("1000");
    expect(issues.map((i) => i.code)).toEqual(["factor_fixed", "unit_is_base", "factor_required", "unit_unknown", "unit_duplicate"]);
  });

  it("finds typed units of one kind that disagree", () => {
    const { issues } = checkConversions("C62", [{ unit: "KGM", factor: "2" }, { unit: "TNE", factor: "1500" }], FACTS);
    expect(issues).toEqual([expect.objectContaining({ code: "factor_disagrees", params: expect.objectContaining({ unit: "KGM", expected: "1.5", other: "TNE" }) })]);
  });
});

describe("packing arithmetic", () => {
  it("derives the third weight and refuses contradictions", () => {
    const r = resolveWeights("160", "9.5", null);
    expect(r.ok && toPlain(r.weights.gross!)).toBe("169.5");
    const t = resolveWeights("25", null, "25.8");
    expect(t.ok && toPlain(t.weights.tare!)).toBe("0.8");
    expect(resolveWeights("10", "1", "12")).toMatchObject({ ok: false, issue: { code: "weights_disagree", params: { expected: "11" } } });
    expect(resolveWeights("10", null, "9")).toMatchObject({ ok: false, issue: { code: "gross_below_net" } });
    expect(resolveWeights(null, "2", "2")).toMatchObject({ ok: false, issue: { code: "gross_below_tare" } });
  });

  it("computes CBM to 6 places half up", () => {
    expect(toPlain(volumeCbm("58", "58", "93", "CMT")!)).toBe("0.312852");
    expect(toPlain(volumeCbm("61", "61", "4.5", "CMT")!)).toBe("0.016745");
    expect(volumeCbm("1", "1", "1", "XXX")).toBeNull();
  });

  it("plans how a quantity packs (partial last package, pallets, containers)", () => {
    const r = planPacking(
      { quantity_per_package: "25", net_weight: "25", tare_weight: "0.12", weight_unit: "KGM", volume_cbm: "0.04", packages_per_pallet: 40, container_fill: [{ container_type: "42G1", packages: 1080 }, { container_type: "22G1", packages: 640 }] },
      "16010",
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan).toEqual({
      quantity: "16010",
      packages: 641,
      full_packages: 640,
      last_package_quantity: "10",
      net_weight: "16010.0000",
      gross_weight: "16086.9200",
      weight_unit: "KGM",
      volume_cbm: "25.640000",
      pallets: 17,
      containers: { "22G1": 2, "42G1": 1 },
    });
    expect(planPacking({ quantity_per_package: "25" }, "0")).toMatchObject({ ok: false, issue: { code: "quantity_positive" } });
  });

  it("gross from a gross-only spec only when every package is full", () => {
    const full = planPacking({ quantity_per_package: "10", gross_weight: "11" }, "30");
    expect(full.ok && full.plan.gross_weight).toBe("33.0000");
    const part = planPacking({ quantity_per_package: "10", gross_weight: "11" }, "35");
    expect(part.ok && part.plan.gross_weight).toBeNull();
  });

  it("re-derives the weight the person didn't send", () => {
    const current = { net_weight: "25", tare_weight: "1", gross_weight: "26" };
    expect(rederiveWeights({ ...current, tare_weight: "2" }, current, { tare_weight: "2" })).toEqual({ net_weight: "25", tare_weight: "2", gross_weight: null });
    expect(rederiveWeights({ ...current, gross_weight: "27" }, current, { gross_weight: "27" })).toEqual({ net_weight: "25", tare_weight: null, gross_weight: "27" });
    expect(rederiveWeights({ ...current, net_weight: "20", gross_weight: "22" }, current, { net_weight: "20", gross_weight: "22" })).toEqual({ net_weight: "20", tare_weight: null, gross_weight: "22" });
  });

  it("checks a whole packing draft and derives figures", () => {
    const ctx = { packageTypes: new Set(["BG", "CT"]), containerTypes: new Set(["22G1"]), converter: UnitConverter.of("KGM", [{ unit: "XBG", factor: "25" }], FACTS) };
    const ok = checkPacking({ name: "25 kg bag", package_type: "BG", quantity_per_package: "25", net_weight: "25", tare_weight: "0.2", length: "60", width: "40", height: "15" }, ctx);
    expect(ok.issues).toEqual([]);
    expect(ok.derived).toMatchObject({ gross_weight: "25.2", weight_unit: "KGM", volume_cbm: "0.036000", dimension_unit: "CMT", quantity_unit: "KGM" });
    const bad = checkPacking(
      { name: "", package_type: "ZZ", quantity_per_package: "0", quantity_unit: "LTR", inner_package_type: "CT", length: "60", container_fill: [{ container_type: "22G1", packages: 1 }, { container_type: "22G1", packages: 2 }] },
      ctx,
    );
    expect(bad.issues.map((i) => i.code)).toEqual([
      "name_required",
      "package_type_unknown",
      "inner_incomplete",
      "quantity_positive",
      "quantity_unit_not_convertible",
      "dimensions_incomplete",
      "container_type_duplicate",
    ]);
  });
});

describe("dangerous goods", () => {
  it("blocks what the API refuses and warns on IMDG plausibility", () => {
    const r = checkDangerousGoods({ un_number: "123", proper_shipping_name: "", imdg_class: "10", subsidiary_risks: ["3"] });
    expect(r.errors.map((e) => e.code)).toEqual(["un_number_format", "psn_required", "imdg_class_format"]);
    const w = checkDangerousGoods({ un_number: "1219", proper_shipping_name: "ISOPROPANOL", imdg_class: "3", subsidiary_risks: ["3"], ems: "FE SD" });
    expect(w.errors).toEqual([]);
    expect(w.warnings.map((x) => x.code)).toEqual(["subsidiary_is_primary", "packing_group_expected", "flash_point_expected", "ems_format"]);
    const gas = checkDangerousGoods({ un_number: "1075", proper_shipping_name: "PETROLEUM GASES, LIQUEFIED", imdg_class: "2.1", packing_group: "II" });
    expect(gas.warnings.map((x) => x.code)).toEqual(["packing_group_not_used"]);
  });

  it("summarises DG details", () => {
    expect(dgSummaryParts({ un_number: "2789", imdg_class: "8", subsidiary_risks: ["3"], packing_group: "II", marine_pollutant: true })).toEqual(["UN2789", "8 (3)", "PG II", "MP"]);
  });
});

describe("guards and view models", () => {
  const [ipa] = productFixtures();

  it("archived products are read-only; only records:archived restores", () => {
    expect(productGuards({ archived_at: null }, ["master:read"])).toMatchObject({ canEdit: false, readOnlyReason: "no_permission" });
    expect(productGuards({ archived_at: "2026-01-01T00:00:00Z" }, ["master:write"])).toMatchObject({ canEdit: false, canRestore: false, canDuplicate: true, readOnlyReason: "archived" });
    expect(productGuards({ archived_at: "2026-01-01T00:00:00Z" }, new Set(["master:write", "records:archived"])).canRestore).toBe(true);
  });

  it("maps a product to a row and a board group", () => {
    const row = toProductRow(ipa);
    expect(row).toMatchObject({ sku: "CHM-IPA-99", hs: "2905.12.20", hsChapter: "29", isDg: true, categoryKey: "category.chemicals", netWeight: "1 KGM" });
    expect(productGroupKey(ipa, "dg")).toBe("dg");
    expect(productGroupKey({ ...ipa, origin_country: null }, "origin_country")).toBe("none");
  });

  it("builds a minimal PATCH body", () => {
    expect(productPatch<{ name: string; grade: string | null; notes: string }>({ name: "A", grade: null, notes: "x" }, { name: "A", grade: "", notes: "y" })).toEqual({ notes: "y" });
  });

  it("suggests a free variant SKU", () => {
    expect(nextVariantSku("SPC-BP-550", new Set(["SPC-BP-550-V2"]))).toBe("SPC-BP-550-V3");
    expect(nextVariantSku("SPC-BP-550-V3", new Set())).toBe("SPC-BP-550-V2");
  });

  it("checks the New product dialog", () => {
    expect(checkProductDraft({ sku: "A B", name: "", unit: "", hs_code: "12", cas_number: "64-19-8", net_weight_per_unit: "1" }).map((i) => i.code)).toEqual([
      "sku_spaces",
      "name_required",
      "unit_required",
      "hs_format",
      "cas_check_digit",
      "weight_unit_required",
    ]);
    expect(checkProductDraft({ sku: "X-1", name: "X", unit: "KGM", hs_code: "29152100", cas_number: "64-19-7" })).toEqual([]);
  });
});
