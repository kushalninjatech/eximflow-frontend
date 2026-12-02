import { describe, expect, it } from "vitest";
import { add, cmp, dec, decOrNull, div, fixed, isDecimalString, mul, plain, quantize, ratio, sub, sum, sumOrNull } from "../decimal";
import { convert, inUnit, normalizeUnit, toKg, IncompatibleUnitsError } from "../units";

describe("exact decimals", () => {
  it("adds and subtracts without float error", () => {
    expect(plain(add("0.1", "0.2"))).toBe("0.3");
    expect(plain(sub("18144", "18000.0000"))).toBe("144");
    expect(plain(sum(["7800.0000", "7800.0000", "2230"]))).toBe("17830");
  });

  it("multiplies exactly and rounds half-up like Python ROUND_HALF_UP", () => {
    expect(fixed(mul("195", "40"), 4)).toBe("7800.0000");
    expect(fixed("2.00005", 4)).toBe("2.0001");
    expect(fixed("-2.00005", 4)).toBe("-2.0001");
    expect(fixed("2.00004", 4)).toBe("2.0000");
    expect(plain(quantize("0.125", 2))).toBe("0.13");
  });

  it("divides to 28 places and compares numerically", () => {
    expect(fixed(div("1", "3"), 6)).toBe("0.333333");
    expect(cmp("10.50", "10.5")).toBe(0);
    expect(cmp("-1", "0.001")).toBe(-1);
    expect(() => div("1", "0")).toThrow();
  });

  it("parses numbers and strings, refuses grouping and exponents", () => {
    expect(plain(dec(12.5))).toBe("12.5");
    expect(plain(dec(".25"))).toBe("0.25");
    expect(isDecimalString("1,000")).toBe(false);
    expect(isDecimalString("1e3")).toBe(false);
    expect(decOrNull("")).toBeNull();
    expect(decOrNull("abc")).toBeNull();
    expect(() => dec("abc")).toThrow();
  });

  it("sumOrNull is null when a value is missing (the backend's _sum)", () => {
    expect(sumOrNull(["1", null])).toBeNull();
    expect(sumOrNull([])).toBeNull();
    expect(plain(sumOrNull(["1", "2"])!)).toBe("3");
  });

  it("ratio is for display only and null on a zero base", () => {
    expect(ratio("12", "40")).toBe(0.3);
    expect(ratio("1", "0")).toBeNull();
  });
});

describe("Rec 20 units", () => {
  it("normalises trade shorthand", () => {
    expect(normalizeUnit("kgs")).toBe("KGM");
    expect(normalizeUnit("CBM")).toBe("MTQ");
    expect(normalizeUnit("mt")).toBe("TNE");
    expect(normalizeUnit("bananas")).toBeNull();
  });

  it("converts exactly within a dimension", () => {
    expect(plain(convert("1000", "LBR", "KGM"))).toBe("453.59237");
    expect(inUnit("20", "TNE", "KGM")).toBe("20000.0000");
    expect(inUnit("453.59237", "KGM", "LBR")).toBe("1000.0000");
    expect(plain(convert("40", "CMT", "MTR"))).toBe("0.4");
    expect(plain(convert("1", "FTQ", "LTR"))).toBe("28.316846592");
    expect(inUnit(null, "KGM", "LBR")).toBeNull();
    expect(toKg("2", "TNE") && plain(toKg("2", "TNE")!)).toBe("2000");
  });

  it("refuses to convert across dimensions", () => {
    expect(() => convert("1", "KGM", "MTQ")).toThrow(IncompatibleUnitsError);
  });
});
