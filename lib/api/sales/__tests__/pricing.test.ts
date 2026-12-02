import { describe, expect, it } from "vitest";
import { advanceAmount, IncompletePricingError, missingText, moneyText, price, priceLine, PricingError, reprice } from "../pricing";
import { chargeRules, validateIncoterm } from "../incoterms";
import { minorUnits } from "../currency";

describe("price()", () => {
  it("prices FOB lines with line and header discounts, rounding each printed amount once", () => {
    const r = price({
      currency: "USD",
      incoterm: "FOB",
      lines: [
        { quantity: "19000", unit_price: "2.98", unit_cost: "2.41" },
        { quantity: "3", unit_price: "0.3335", discount_pct: "10", unit_cost: "0.20" },
      ],
      discount_pct: "2",
    });
    expect(r.lines[0].gross.toFixed(2)).toBe("56620.00");
    // 3 × 0.3335 = 1.0005 → 1.00; discount 0.10005 → 0.10
    expect(r.lines[1].gross.toFixed(2)).toBe("1.00");
    expect(r.lines[1].discount.toFixed(2)).toBe("0.10");
    expect(r.subtotal.toFixed(2)).toBe("56620.90");
    expect(r.discount.toFixed(2)).toBe("1132.42");
    expect(r.goods_value.toFixed(2)).toBe("55488.48");
    expect(r.total.toFixed(2)).toBe("55488.48");
    expect(r.cost_total?.toFixed(2)).toBe("45790.60");
    expect(r.margin?.toFixed(2)).toBe("9697.88");
    expect(r.margin_pct?.toFixed(2)).toBe("17.48");
  });

  it("uses the currency's minor unit (JPY 0, KWD 3)", () => {
    const jpy = price({ currency: "JPY", incoterm: "EXW", lines: [{ quantity: "3", unit_price: "333.5" }] });
    expect(jpy.total.toFixed(0)).toBe("1001");
    const kwd = price({ currency: "KWD", incoterm: "EXW", lines: [{ quantity: "7", unit_price: "1.2345" }] });
    expect(kwd.total.toFixed(3)).toBe("8.642");
    expect(moneyText("125000", "JPY")).toBe("125000");
    expect(minorUnits("KWD")).toBe(3);
    expect(minorUnits("usd")).toBeNull();
  });

  it("CIF needs freight and insurance; insurance from a rate contains its own premium", () => {
    expect(() => price({ currency: "USD", incoterm: "CIF", lines: [{ quantity: "1", unit_price: "1000" }] })).toThrow(IncompletePricingError);
    const r = price({ currency: "USD", incoterm: "CIF", lines: [{ quantity: "100", unit_price: "100" }], freight: "1200", insurance_rate_pct: "0.15" });
    // rk = 0.0015 × 1.1 = 0.00165; I = 0.00165 × 11200 / 0.99835 = 18.51...
    expect(r.insurance.toFixed(2)).toBe("18.51");
    expect(r.total.toFixed(2)).toBe("11218.51");
    expect(r.insured_value?.toFixed(2)).toBe("12340.36");
  });

  it("refuses charges the Incoterm doesn't carry and inconsistent inputs", () => {
    const base = { currency: "USD", lines: [{ quantity: "1", unit_price: "10" }] };
    expect(() => price({ ...base, incoterm: "FOB", freight: "100" })).toThrow(/don't include freight/);
    expect(() => price({ ...base, incoterm: "CFR", freight: "0" })).toThrow(/must include freight/);
    expect(() => price({ ...base, incoterm: "FOB", discount_pct: "5", discount_amount: "1" })).toThrow(/not both/);
    expect(() => price({ ...base, incoterm: "FOB", discount_amount: "11" })).toThrow(/larger than the lines/);
    expect(() => price({ ...base, incoterm: "CIF", freight: "10.005", insurance: "1" })).toThrow(/decimal places/);
    expect(() => price({ currency: "USD", incoterm: "FOB", lines: [{ quantity: "0", unit_price: "1" }] })).toThrow(/more than zero/);
    expect(() => price({ currency: "USD", incoterm: "FOB", lines: [{ quantity: "1", unit_price: "1", currency: "EUR" }] })).toThrow(/Every line must be in USD/);
    expect(() => price({ currency: "XYZ", incoterm: "FOB", lines: [{ quantity: "1", unit_price: "1" }] })).toThrow(PricingError);
    expect(() => price({ currency: "USD", incoterm: "FOB", lines: [] })).toThrow(/at least one line/);
  });

  it("D terms may show insurance; E/F terms may not", () => {
    expect(chargeRules("DAP")).toEqual({ freight: "required", insurance: "optional" });
    expect(chargeRules("CIP")).toEqual({ freight: "required", insurance: "required" });
    expect(chargeRules("FCA")).toEqual({ freight: "forbidden", insurance: "forbidden" });
    expect(chargeRules(null)).toEqual({ freight: "optional", insurance: "optional" });
  });

  it("has no margin unless every line has a cost", () => {
    const r = price({ currency: "EUR", incoterm: "FCA", lines: [{ quantity: "2", unit_price: "5", unit_cost: "4" }, { quantity: "1", unit_price: "1" }] });
    expect(r.margin).toBeNull();
    expect(r.margin_pct).toBeNull();
  });
});

describe("reprice() and helpers", () => {
  it("returns per-line amounts and what's missing on an incomplete draft", () => {
    const r = reprice({ currency: "USD", incoterm: "CFR", lines: [{ quantity: "10", unit_price: "2.5" }, { quantity: "5", unit_price: null }] });
    expect(r.pricing_status).toBe("incomplete");
    expect(r.pricing_missing).toEqual(["price:2", "freight"]);
    expect(r.total_amount).toBeNull();
    expect(r.lines[0].line_total).toBe("25.00");
    expect(r.lines[1].line_total).toBeNull();
    expect(missingText(r.pricing_missing)).toBe("the price on line 2, freight");
  });

  it("returns stored strings on a complete quotation", () => {
    const r = reprice({ currency: "USD", incoterm: "FOB", lines: [{ quantity: "10", unit_price: "2.5", unit_cost: "2" }] });
    expect(r).toMatchObject({ pricing_status: "complete", total_amount: "25.00", margin_amount: "5.00", margin_pct: "20.00" });
  });

  it("priceLine is null without a price", () => {
    expect(priceLine({ quantity: "1" }, "USD")).toBeNull();
    expect(priceLine({ quantity: "4", unit_price: "2.125" }, "USD")?.gross.toFixed(2)).toBe("8.50");
  });

  it("advance is a rounded share of the total", () => {
    expect(advanceAmount("10000.55", "30", "USD").toFixed(2)).toBe("3000.17");
    expect(() => advanceAmount("100", "120", "USD")).toThrow();
  });
});

describe("validateIncoterm()", () => {
  it("needs a named place and refuses legacy and sea-only terms for other modes", () => {
    expect(validateIncoterm("FOB", "Nhava Sheva")).toEqual([]);
    expect(validateIncoterm("FOB", " ")[0].code).toBe("incoterm_place_required");
    expect(validateIncoterm("DDU", "Hamburg")[0].message).toMatch(/Use DAP/);
    expect(validateIncoterm("XXX", "a")[0].code).toBe("incoterm_unknown");
    expect(validateIncoterm("CIF", "Mombasa", { mode: "air" })[0].message).toMatch(/Use CIP/);
    expect(validateIncoterm(null, null)[0].code).toBe("incoterm_required");
  });
});
