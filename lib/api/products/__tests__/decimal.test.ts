import { describe, expect, it } from "vitest";
import { add, cmp, dec, div, isDecimal, mul, quantize, sub, sum, toAtLeast, toFixed, toInteger, toPlain, tryDec } from "../decimal";

describe("decimal", () => {
  it("parses strings, numbers and exponents exactly", () => {
    expect(toFixed(dec("123.45"))).toBe("123.45");
    expect(toFixed(dec("-0.5"))).toBe("-0.5");
    expect(toFixed(dec(".5"))).toBe("0.5");
    expect(toFixed(dec("1e3"))).toBe("1000");
    expect(toFixed(dec("1.5e-3"))).toBe("0.0015");
    expect(toFixed(dec(0.1))).toBe("0.1");
    expect(() => dec("1,000")).toThrow();
    expect(tryDec("abc")).toBeNull();
    expect(tryDec("")).toBeNull();
    expect(isDecimal("12.")).toBe(true);
    expect(isDecimal(".")).toBe(false);
  });

  it("adds, subtracts and multiplies without float error", () => {
    expect(toPlain(add("0.1", "0.2"))).toBe("0.3");
    expect(toPlain(sub("1", "0.9"))).toBe("0.1");
    expect(toPlain(mul("19000", "2.98"))).toBe("56620");
    expect(toPlain(sum(["1.10", "2.20", "3.30"]))).toBe("6.6");
  });

  it("rounds with the backend's modes", () => {
    expect(toFixed(quantize("2.345", 2, "half_up"))).toBe("2.35");
    expect(toFixed(quantize("-2.345", 2, "half_up"))).toBe("-2.35");
    expect(toFixed(quantize("2.345", 2, "half_even"))).toBe("2.34");
    expect(toFixed(quantize("2.355", 2, "half_even"))).toBe("2.36");
    expect(toFixed(quantize("2.341", 2, "up"))).toBe("2.35");
    expect(toFixed(quantize("-2.341", 2, "up"))).toBe("-2.34");
    expect(toFixed(quantize("2.349", 2, "down"))).toBe("2.34");
    expect(toFixed(quantize("-2.341", 2, "down"))).toBe("-2.35");
    expect(toFixed(quantize("5", 2))).toBe("5.00");
  });

  it("divides to a fixed number of places", () => {
    expect(toFixed(div("1", "3", 4))).toBe("0.3333");
    expect(toFixed(div("2", "3", 4))).toBe("0.6667");
    expect(toFixed(div("10", "4", 2))).toBe("2.50");
    expect(toFixed(div("-1", "8", 2))).toBe("-0.13");
    expect(() => div("1", "0")).toThrow();
  });

  it("compares across scales and formats", () => {
    expect(cmp("1.50", "1.5")).toBe(0);
    expect(cmp("-1", "0.1")).toBe(-1);
    expect(toInteger("2.1", "up")).toBe(BigInt(3));
    expect(toInteger("2.9", "down")).toBe(BigInt(2));
    expect(toPlain("100.000")).toBe("100");
    expect(toPlain("-0.000")).toBe("0");
    expect(toAtLeast("12.5", 2)).toBe("12.50");
    expect(toAtLeast("1.23456", 2)).toBe("1.23456");
  });
});
