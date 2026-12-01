import { describe, expect, it } from "vitest";
import { agrees, applicableRules, countOpen, evaluate, fingerprint, humanSource, matrix, reconcile, similarity, type CheckRuleDef, type CheckSource } from "../logic/consistency";
import { decimalEquals, difference, parseDecimal, sumDecimals, toString, withinTolerance } from "../logic/decimal";
import type { Discrepancy } from "../types";

describe("exact decimals", () => {
  it("parses, sums and compares without floats", () => {
    expect(toString(parseDecimal("1,234.50")!)).toBe("1234.50");
    expect(parseDecimal("abc")).toBeNull();
    expect(parseDecimal(".5")).toEqual({ int: BigInt(5), scale: 1 });
    expect(sumDecimals(["0.1", "0.2", null, "x"])).toBe("0.3");
    expect(sumDecimals(["18400.000", "184.5"])).toBe("18584.500");
    expect(decimalEquals("18.40", "18.4")).toBe(true);
    expect(difference("100", "99.75")).toBe("-0.25");
    expect(toString(parseDecimal("-0.05")!)).toBe("-0.05");
  });

  it("checks a percentage tolerance exactly at the edge", () => {
    expect(withinTolerance("18584", "18676.92", "0.5")).toBe(true);
    expect(withinTolerance("18584", "18676.93", "0.5")).toBe(false);
    expect(withinTolerance("0", "0", "5")).toBe(true);
    expect(withinTolerance("0", "0.01", "5")).toBe(false);
  });
});

describe("agrees (check operators)", () => {
  it("exact, normalised and fuzzy text", () => {
    expect(agrees({ operator: "exact" }, "INV/1", "INV/1")).toBe(true);
    expect(agrees({ operator: "exact" }, "INV/1", "inv/1")).toBe(false);
    expect(agrees({ operator: "normalized_text" }, "TO THE ORDER OF\nNORDBANK AG", "To the order of Nordbank AG.")).toBe(true);
    expect(agrees({ operator: "fuzzy_text" }, "Meridian Exports Private Limited", "Meridian Exports Limited Private")).toBe(true);
    expect(agrees({ operator: "fuzzy_text" }, "Meridian Exports Private Limited", "Meridian Exports Pvt. Ltd.")).toBe(false);
    expect(similarity("a b", "a b")).toBe(1);
  });

  it("numbers within tolerance, sets in any order, dates in order", () => {
    expect(agrees({ operator: "numeric_tolerance" }, "480", "480.0")).toBe(true);
    expect(agrees({ operator: "numeric_tolerance", tolerance_pct: "0.5" }, "24240", "24300")).toBe(true);
    expect(agrees({ operator: "numeric_tolerance", tolerance_pct: "0.5" }, "24240", "24400")).toBe(false);
    expect(agrees({ operator: "as_set" }, ["MSKU4182735", "MSKU4182743"], "msku4182743, MSKU4182735")).toBe(true);
    expect(agrees({ operator: "as_set" }, ["A"], ["A", "B"])).toBe(false);
    expect(agrees({ operator: "date_order" }, "2026-12-14", "2026-12-05T10:00:00Z")).toBe(true);
    expect(agrees({ operator: "date_order" }, "2026-12-14", "2026-12-15")).toBe(false);
  });

  it("blank on both sides agrees; blank on one side doesn't", () => {
    expect(agrees({ operator: "exact" }, null, "")).toBe(true);
    expect(agrees({ operator: "exact" }, "x", null)).toBe(false);
  });
});

const rules: CheckRuleDef[] = [
  { rule_key: "consignee_lc", rule_name: "Consignee as the LC requires", field_key: "consignee.text", label: "Consignee", operator: "normalized_text", severity: "blocking", reference: "LC", subjects: ["BL_DRAFT", "CI"] },
  { rule_key: "consignee_order", rule_name: "Consignee as on the order", field_key: "consignee.text", label: "Consignee", operator: "normalized_text", severity: "blocking", reference: "MASTER", skip_when: "LC" },
  { rule_key: "gross", rule_name: "Gross weight within 0.5%", field_key: "goods.gross_weight_kg", label: "Gross weight (kg)", operator: "numeric_tolerance", severity: "warning", reference: "MASTER", tolerance_pct: "0.5" },
  { rule_key: "bl_number", rule_name: "BL number stated", field_key: "transport.bl_number", label: "BL number", operator: "presence", severity: "info", reference: "MASTER", subjects: ["BL_DRAFT"] },
];

const src = (source: string, values: CheckSource["values"], document_id: string | null = null): CheckSource => ({ source, document_id, document_type_code: source, doc_number: null, values });

describe("evaluate", () => {
  const sources = [
    src("MASTER", { "consignee.text": "TO ORDER OF NORDBANK", "goods.gross_weight_kg": "18584", "transport.bl_number": "MAEU1" }),
    src("LC", { "consignee.text": "TO ORDER OF NORDBANK" }),
    src("BL_DRAFT", { "consignee.text": "Rhein Chemie Handel GmbH", "goods.gross_weight_kg": "18590" }, "doc-bl"),
    src("CI", { "consignee.text": "to order of Nordbank", "goods.gross_weight_kg": "18900" }, "doc-ci"),
  ];

  it("uses the LC rule where an LC exists and skips the order rule it replaces", () => {
    expect(applicableRules(rules, sources).map((r) => r.rule_key)).toEqual(["consignee_lc", "gross", "bl_number"]);
    expect(applicableRules(rules, sources.filter((s) => s.source !== "LC")).map((r) => r.rule_key)).toEqual(["consignee_order", "gross", "bl_number"]);
  });

  it("finds each mismatch once per subject, blocking first, with an explanation and a fix", () => {
    const out = evaluate(rules, sources);
    expect(out.map((f) => [f.rule_key, f.subject_source, f.severity])).toEqual([
      ["consignee_lc", "BL_DRAFT", "blocking"],
      ["gross", "CI", "warning"],
      ["bl_number", "BL_DRAFT", "info"],
    ]);
    expect(out[0]).toMatchObject({ fingerprint: fingerprint("consignee_lc", "consignee.text", "BL_DRAFT"), subject_document_id: "doc-bl", reference_value: "TO ORDER OF NORDBANK" });
    expect(out[0].explanation).toContain("BL draft");
    expect(out[0].suggested_fix).toBe('Change it to "TO ORDER OF NORDBANK".');
    expect(out[2].explanation).toContain("missing");
    expect(humanSource("LC")).toBe("letter of credit");
  });
});

describe("reconcile across runs", () => {
  const row = (fp: string, status: Discrepancy["status"]) => ({ fingerprint: fp, status });
  const finding = (fp: string) => ({ fingerprint: fp }) as ReturnType<typeof evaluate>[number];

  it("adds new findings, fixes the ones gone, reopens the ones back, keeps decisions", () => {
    const existing = [row("a", "open"), row("b", "open"), row("c", "fixed"), row("d", "accepted"), row("e", "dismissed")];
    const { added, changed } = reconcile(existing, [finding("a"), finding("c"), finding("d"), finding("new")]);
    expect(added.map((f) => f.fingerprint)).toEqual(["new"]);
    expect(changed.map((c) => [c.row.fingerprint, c.status])).toEqual([
      ["c", "open"],
      ["b", "fixed"],
    ]);
  });

  it("counts open discrepancies by severity", () => {
    expect(countOpen([{ status: "open", severity: "blocking" }, { status: "fixed", severity: "blocking" }, { status: "open", severity: "info" }])).toEqual({ blocking: 1, warning: 0, info: 1 });
  });
});

describe("matrix (DOC-09)", () => {
  it("rows per field, a cell per source, mismatches first", () => {
    const m = matrix(
      "shp",
      rules,
      [
        src("MASTER", { "consignee.text": "TO ORDER OF NORDBANK", "goods.gross_weight_kg": "18584", "transport.bl_number": "MAEU1" }),
        src("LC", { "consignee.text": "TO ORDER OF NORDBANK" }),
        src("BL_DRAFT", { "consignee.text": "Rhein Chemie", "goods.gross_weight_kg": "18590", "transport.bl_number": null }, "doc-bl"),
      ],
      [{ id: "d1", field_key: "consignee.text", status: "open" } as Discrepancy],
      "run-1",
      new Date("2026-12-02T00:00:00Z"),
    );
    expect(m.columns.map((c) => c.source)).toEqual(["MASTER", "LC", "BL_DRAFT"]);
    expect(m.rows.map((r) => [r.field_key, r.state])).toEqual([
      ["consignee.text", "mismatch"],
      ["transport.bl_number", "missing"],
      ["goods.gross_weight_kg", "match"],
    ]);
    expect(m.rows[0]).toMatchObject({ reference: "LC", severity: "blocking", discrepancy_ids: ["d1"] });
    expect(m.rows[0].cells.BL_DRAFT).toMatchObject({ state: "mismatch", value: "Rhein Chemie", evidence_ref: "doc-bl:consignee.text" });
    expect(m.rows[2].cells.LC.state).toBe("not_applicable");
    expect(m.counts).toEqual({ match: 1, mismatch: 1, missing: 1 });
    expect(m).toMatchObject({ check_run_id: "run-1", computed_at: "2026-12-02T00:00:00.000Z" });
  });
});
