import { describe, expect, it } from "vitest";
import { applyLadder, calculateCosting, CostingError } from "../costing";

// Reference values computed with the backend's own app/services/costing.py.
const SHEET = {
  currency: "USD",
  lines: [
    { quantity: "1000", unit: "kg", unit_cost: "2.40", packing_cost: "0.10", ref: "a" },
    { quantity: "500", unit: "kg", unit_cost: "3.00", ref: "b" },
  ],
  elements: [
    { code: "inland_origin" as const, basis: "per_lot" as const, amount: "300" },
    { code: "main_freight" as const, basis: "per_lot" as const, amount: "1500" },
    { code: "insurance" as const, basis: "percent" as const, rate_pct: "0.2" },
    { code: "commission" as const, basis: "percent" as const, rate_pct: "3" },
  ],
  margin_pct: "15",
  incoterm: "CIF" as const,
  incentives: [{ code: "RODTEP", name: "RoDTEP", rate_pct: "1.5" }],
};

describe("calculateCosting()", () => {
  it("prices the whole ladder like the backend", () => {
    const { read } = calculateCosting(SHEET);
    const term = (code: string) => read.ladder.find((t) => t.incoterm === code)!;

    expect(term("EXW").lines.map((l) => [l.unit_price, l.line_total])).toEqual([["3.0488", "3048.80"], ["3.6585", "1829.25"]]);
    expect(term("EXW")).toMatchObject({ price_total: "4878.05", cost_total: "4000.00", percent_total: "146.34", margin_amount: "731.71", margin_pct: "15.00", incentives_total: "0.00" });

    expect(term("FOB")).toMatchObject({ price_total: "5243.85", cost_total: "4300.00", percent_total: "157.32", margin_amount: "786.53", incentives_total: "78.66", margin_with_incentives_pct: "16.50" });

    const cif = term("CIF");
    expect(cif.selected).toBe(true);
    expect(cif).toMatchObject({ price_total: "7092.15", cost_total: "5800.00", percent_total: "228.37", margin_amount: "1063.78", margin_with_incentives_pct: "16.11" });
    expect(cif.components.map((c) => [c.code, c.amount])).toEqual([
      ["goods", "3900.00"],
      ["packing", "100.00"],
      ["inland_origin", "300.00"],
      ["main_freight", "1500.00"],
      ["insurance", "15.60"],
      ["commission", "212.77"],
    ]);
    expect(read.margins).toEqual([
      { ref: "a", margin_pct: "15.00", from_target: false },
      { ref: "b", margin_pct: "15.00", from_target: false },
    ]);
  });

  it("solves the margin from a target price and converts supplier costs", () => {
    const { read } = calculateCosting({
      currency: "EUR",
      lines: [{ quantity: "200", unit: "pcs", unit_cost: "900", cost_currency: "INR", target_unit_price: "12" }],
      elements: [{ code: "main_freight", basis: "per_lot", amount: "150" }],
      fx_rates: [{ base: "EUR", quote: "INR", rate: "90" }],
      incoterm: "CFR",
    });
    expect(read.margins[0]).toEqual({ ref: null, margin_pct: "10.42", from_target: true });
    expect(read.ladder.find((t) => t.incoterm === "CFR")!.lines[0].unit_price).toBe("12.0000");
    expect(read.ladder.find((t) => t.incoterm === "FOB")!.lines[0].unit_price).toBe("11.1628");
    expect(read.fx).toEqual([{ base: "EUR", quote: "INR", rate: "90", rate_date: null, source: "given" }]);
  });

  it("refuses input it can't cost", () => {
    const one = [{ quantity: "1", unit: "kg", unit_cost: "1" }];
    expect(() => calculateCosting({ currency: "USD", lines: one })).toThrow(/target margin/);
    expect(() => calculateCosting({ currency: "USD", lines: [], margin_pct: "10" })).toThrow(CostingError);
    expect(() => calculateCosting({ currency: "USD", lines: one, margin_pct: "100" })).toThrow(/less than 100%/);
    expect(() => calculateCosting({ currency: "USD", lines: [{ ...one[0], cost_currency: "INR" }], margin_pct: "10" })).toThrow(/exchange rate from INR/);
    expect(() =>
      calculateCosting({ currency: "USD", lines: one, margin_pct: "10", elements: [{ code: "main_freight", basis: "percent", rate_pct: "3" }] }),
    ).toThrow(/can't be a percentage/);
    expect(() =>
      calculateCosting({ currency: "USD", lines: one, margin_pct: "60", elements: [{ code: "commission", basis: "percent", rate_pct: "45" }] }),
    ).toThrow(/leave nothing/);
    expect(() =>
      calculateCosting({ currency: "USD", lines: [...one, { quantity: "2", unit: "pcs" }], margin_pct: "10", elements: [{ code: "packing", basis: "per_unit", amount: "1" }] }),
    ).toThrow(/different units/);
  });

  it("applies the CIF price onto quotation lines with freight and insurance pulled out", () => {
    const outcome = calculateCosting(SHEET);
    const applied = applyLadder(outcome, "CIF", ["1000", "500"], "USD", { separateFreight: true, separateInsurance: true });
    expect(applied.freight_amount).toBe("1500.00");
    expect(applied.insurance_amount).toBe("15.60");
    expect(applied.lines).toHaveLength(2);
    // Goods price per unit is the CIF unit price less its share of freight and insurance.
    expect(Number(applied.lines[0].unit_price)).toBeLessThan(4.4326);
  });
});
