import { describe, expect, it } from "vitest";
import * as D from "../decimal";

describe("exact decimals", () => {
  it("adds, subtracts and multiplies without float error", () => {
    expect(D.add("0.1", "0.2")).toBe("0.3");
    expect(D.sub("1250.50", "49.5")).toBe("1201");
    expect(D.mul("63955", "84.01")).toBe("5372859.55");
    expect(D.sum(["0.1", "0.2", null, undefined, "-0.3"])).toBe("0");
    expect(D.sum(Array.from({ length: 1000 }, () => "9007199254740.9931"))).toBe("9007199254740993.1");
  });

  it("divides with half-up rounding", () => {
    expect(D.div("1", "3", 4)).toBe("0.3333");
    expect(D.div("2", "3", 4)).toBe("0.6667");
    expect(D.div("-2", "3", 2)).toBe("-0.67");
    expect(() => D.div("1", "0")).toThrow(RangeError);
  });

  it("compares and normalises", () => {
    expect(D.cmp("1.50", "1.5")).toBe(0);
    expect(D.lt("-0.01", "0")).toBe(true);
    expect(D.normalize("-0.000")).toBe("0");
    expect(D.normalize(".5")).toBe("0.5");
    expect(D.min("2", "10")).toBe("2");
    expect(D.max("2", "10")).toBe("10");
    expect(D.abs("-3.20")).toBe("3.2");
    expect(D.neg("3")).toBe("-3");
  });

  it("refuses floats and junk", () => {
    expect(() => D.add(0.1, 1)).toThrow(TypeError);
    expect(() => D.add("1,000", "1")).toThrow(/Not a decimal/);
    expect(D.isDecimal("12.")).toBe(true);
    expect(D.isDecimal("1e3")).toBe(false);
    expect(D.isPositiveAmount("0")).toBe(false);
    expect(D.isPositiveAmount("0.01")).toBe(true);
  });

  it("rounds to ISO 4217 minor units", () => {
    expect(D.minorUnits("USD")).toBe(2);
    expect(D.minorUnits("JPY")).toBe(0);
    expect(D.minorUnits("KWD")).toBe(3);
    expect(D.quantum("KWD")).toBe("0.001");
    expect(D.quantum("JPY")).toBe("1");
    expect(D.roundMoney("10.005", "USD")).toBe("10.01");
    expect(D.roundMoney("-10.005", "USD")).toBe("-10.01");
    expect(D.roundMoney("1500.5", "JPY")).toBe("1501");
    expect(D.roundMoney("12", "KWD")).toBe("12.000");
    expect(D.fitsMinorUnit("10.005", "USD")).toBe(false);
    expect(D.fitsMinorUnit("10.005", "KWD")).toBe(true);
    expect(() => D.money("10.005", "USD")).toThrow();
    expect(D.money("10.5", "USD")).toBe("10.50");
  });

  it("converts once in the target currency", () => {
    expect(D.convert("1000", "83.3315", "INR")).toBe("83331.50");
    expect(D.convert("4860000", "0.5612", "INR")).toBe("2727432.00");
    expect(D.convertBack("83331.50", "83.3315", "USD")).toBe("1000.00");
    expect(D.invertRate("0.8420")).toBe("1.18764846");
    expect(() => D.convertBack("1", "0", "USD")).toThrow(RangeError);
  });

  it("percentages and shares", () => {
    expect(D.percentOf("64000", "5")).toBe("3200");
    expect(D.share("1", "3", 1)).toBe("33.3");
    expect(D.share("5", "0")).toBe("0.0");
    expect(D.round("2.5", 0)).toBe("3");
  });

  it("parses what people type", () => {
    expect(D.parseAmountInput("12,450.50")).toBe("12450.5");
    expect(D.parseAmountInput(" 1 000 ")).toBe("1000");
    expect(D.parseAmountInput("abc")).toBeNull();
    expect(D.parseAmountInput("")).toBeNull();
  });
});
