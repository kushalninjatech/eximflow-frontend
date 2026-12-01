import { describe, expect, it } from "vitest";
import { add, compare, div, exceedsScale, formatDecimal, mul, normalize, parseDecimal, round, sub } from "../lib/decimal";

describe("parseDecimal", () => {
  it("reads the locale's separators and the plain form", () => {
    expect(parseDecimal("1,234.56", "en")).toBe("1234.56");
    expect(parseDecimal("1.234,56", "de-DE")).toBe("1234.56");
    expect(parseDecimal("1234.56", "de-DE")).toBe("1234.56");
    expect(parseDecimal("1.234.567", "de-DE")).toBe("1234567");
    expect(parseDecimal("12,34,567.5", "en-IN")).toBe("1234567.5");
    expect(parseDecimal("1 234,5", "fr-FR")).toBe("1234.5");
  });
  it("handles signs, parentheses, blanks and junk", () => {
    expect(parseDecimal("-12.50", "en")).toBe("-12.5");
    expect(parseDecimal("(3,200.50)", "en")).toBe("-3200.5");
    expect(parseDecimal(".5", "en")).toBe("0.5");
    expect(parseDecimal("", "en")).toBeNull();
    expect(parseDecimal("12a", "en")).toBeNull();
    expect(parseDecimal("-0", "en")).toBe("0");
  });
});

describe("arithmetic is exact", () => {
  it("adds and subtracts without float error", () => {
    expect(add("0.1", "0.2")).toBe("0.3");
    expect(sub("10", "0.01")).toBe("9.99");
    expect(add("-5", "5")).toBe("0");
  });
  it("multiplies and divides", () => {
    expect(mul("18.4", "1000")).toBe("18400");
    expect(mul("42504", "89.42")).toBe("3800707.68");
    expect(div("1", "3", 4)).toBe("0.3333");
    expect(div("18400", "1000", 3)).toBe("18.4");
    expect(() => div("1", "0")).toThrow();
  });
  it("rounds half-even and compares", () => {
    expect(round("2.345", 2)).toBe("2.34");
    expect(round("2.355", 2)).toBe("2.36");
    expect(round("-1.005", 2)).toBe("-1");
    expect(compare("1.10", "1.1")).toBe(0);
    expect(compare("-2", "1")).toBe(-1);
    expect(normalize("1.2300")).toBe("1.23");
  });
  it("flags more decimals than allowed", () => {
    expect(exceedsScale("12.345", 2)).toBe(true);
    expect(exceedsScale("12.340", 2)).toBe(false);
    expect(exceedsScale("1250000.5", 0)).toBe(true);
  });
});

describe("formatDecimal", () => {
  it("groups per locale and pads to the minimum digits", () => {
    expect(formatDecimal("1234567.5", "en", { minDigits: 2 })).toBe("1,234,567.50");
    expect(formatDecimal("1234567.5", "en-IN", { minDigits: 2 })).toBe("12,34,567.50");
    expect(formatDecimal("1234.5", "de-DE", { minDigits: 2 })).toBe("1.234,50");
    expect(formatDecimal("-3200.5", "en", { minDigits: 2 })).toBe("−3,200.50");
  });
  it("never drops digits silently", () => {
    expect(formatDecimal("1.23456", "en", { minDigits: 2, maxDigits: 2 })).toBe("1.23456");
  });
});
