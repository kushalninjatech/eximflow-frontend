import { describe, expect, it } from "vitest";
import { add, cmp, dec, div, isDecimal, max, money, mul, percentOf, plusPercent, round, sub, sum, toFixed, toPlain, tryDec } from "../decimal";

describe("exact decimals", () => {
  it("parses strings and numbers without floats", () => {
    expect(dec("125000.50")).toEqual({ u: BigInt(12500050), s: 2 });
    expect(dec(".5")).toEqual({ u: BigInt(5), s: 1 });
    expect(dec("-3")).toEqual({ u: BigInt(-3), s: 0 });
    expect(dec(42)).toEqual({ u: BigInt(42), s: 0 });
    expect(() => dec("1,000.00")).toThrow();
    expect(() => dec("abc")).toThrow();
    expect(tryDec("")).toBeNull();
    expect(isDecimal("12.3")).toBe(true);
    expect(isDecimal("12.3.4")).toBe(false);
  });

  it("adds, subtracts and multiplies exactly", () => {
    expect(toPlain(add("0.1", "0.2"))).toBe("0.3");
    expect(toPlain(sub("189675.00", "126450.00"))).toBe("63225");
    expect(toFixed(mul("121800.00", "83.42"), 2)).toBe("10160556.00");
    expect(toPlain(sum(["1.005", "2", "0.995"]))).toBe("4");
  });

  it("rounds half away from zero", () => {
    expect(toFixed(round("2.345", 2), 2)).toBe("2.35");
    expect(toFixed(round("-2.345", 2), 2)).toBe("-2.35");
    expect(toFixed(round("2.344", 2), 2)).toBe("2.34");
    expect(toFixed("5", 2)).toBe("5.00");
  });

  it("divides to a scale", () => {
    expect(toFixed(div("10", "3", 4), 4)).toBe("3.3333");
    expect(toFixed(div("2", "3", 2), 2)).toBe("0.67");
    expect(() => div("1", "0")).toThrow();
  });

  it("formats money by ISO minor units", () => {
    expect(money("14820000", "JPY")).toBe("14820000");
    expect(money("420.5", "KWD")).toBe("420.500");
    expect(money("10.005", "USD")).toBe("10.01");
  });

  it("percentages and tolerances", () => {
    expect(percentOf("126450", "189675")).toBe("66.67");
    expect(percentOf("1", "0")).toBe("0.00");
    expect(toPlain(plusPercent("189675.00", "5"))).toBe("199158.75");
    expect(toPlain(plusPercent("82500", "-5"))).toBe("78375");
  });

  it("compares", () => {
    expect(cmp("1.50", "1.5")).toBe(0);
    expect(cmp("2", "10")).toBe(-1);
    expect(toPlain(max("-1", "0"))).toBe("0");
  });
});
