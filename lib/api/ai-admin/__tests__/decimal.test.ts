import { describe, expect, it } from "vitest";
import * as D from "@/lib/api/ai-admin/decimal";

describe("exact decimals", () => {
  it("adds without float error", () => {
    expect(D.add(["0.1", "0.2"], 2)).toBe("0.30");
    expect(D.add(["1037420.105", "-0.005"], 3)).toBe("1037420.100");
  });

  it("rounds half away from zero", () => {
    expect(D.format(D.parse("2.345"), 2)).toBe("2.35");
    expect(D.format(D.parse("-2.345"), 2)).toBe("-2.35");
    expect(D.format(D.parse("-0.001"), 2)).toBe("0.00");
  });

  it("multiplies and divides", () => {
    expect(D.multiply("1234.5", "0.0125", 4)).toBe("15.4313");
    expect(D.divide("10", "3", 4)).toBe("3.3333");
    expect(D.divide("2", "3", 2)).toBe("0.67");
    expect(D.divide("1", "0")).toBeNull();
  });

  it("computes percentages", () => {
    expect(D.percent("96", "120", 1)).toBe("80.0");
    expect(D.percent("1", "3", 1)).toBe("33.3");
    expect(D.percent("1", "0")).toBeNull();
  });

  it("rounds up to a step", () => {
    expect(D.roundUpTo("2.31", "0.1")).toBe("2.4");
    expect(D.roundUpTo("2.3", "0.1")).toBe("2.3");
    expect(D.roundUpTo("0.01", "0.1")).toBe("0.1");
  });

  it("compares, trims and validates", () => {
    expect(D.compare("10.0", "9.99")).toBe(1);
    expect(D.compare("1.50", "1.5")).toBe(0);
    expect(D.trim("12.500")).toBe("12.5");
    expect(D.trim("3.000")).toBe("3");
    expect(D.isDecimal("1e3")).toBe(false);
    expect(() => D.parse("abc")).toThrow();
    expect(D.max(["1", "12.5", "3"])).toBe("12.5");
  });
});
