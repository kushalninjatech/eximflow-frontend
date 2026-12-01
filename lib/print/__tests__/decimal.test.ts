import { describe, expect, it } from "vitest";
import { add, compare, div, formatAmount, formatDecimal, lineAmount, minorUnits, mul, percentOf, round, splitMoney, sub, sum } from "../decimal";

describe("exact decimals", () => {
  it("adds without float drift", () => {
    expect(add("0.1", "0.2")).toBe("0.3");
    expect(sum(["0.10", "0.20", "0.30"])).toBe("0.60");
    expect(sum(Array.from({ length: 1000 }, () => "0.01"))).toBe("10.00");
    expect(sub("10", "0.01")).toBe("9.99");
  });

  it("multiplies exactly", () => {
    expect(mul("1234.5", "18.400")).toBe("22714.8000");
    expect(mul("-2.5", "4")).toBe("-10.0");
    expect(mul("0.07", "3")).toBe("0.21");
  });

  it("rounds half away from zero", () => {
    expect(round("2.345", 2)).toBe("2.35");
    expect(round("2.344", 2)).toBe("2.34");
    expect(round("-2.345", 2)).toBe("-2.35");
    expect(round("1.005", 2)).toBe("1.01"); // float would give 1.00
    expect(round("7", 3)).toBe("7.000");
    expect(round("0.5", 0)).toBe("1");
  });

  it("divides to a given precision", () => {
    expect(div("1", "3", 4)).toBe("0.3333");
    expect(div("2", "3", 2)).toBe("0.67");
    expect(div("18", "100", 6)).toBe("0.180000");
  });

  it("compares", () => {
    expect(compare("1.10", "1.1")).toBe(0);
    expect(compare("1.09", "1.1")).toBe(-1);
    expect(compare("-1", "-2")).toBe(1);
  });

  it("knows ISO 4217 minor units", () => {
    expect(minorUnits("USD")).toBe(2);
    expect(minorUnits("JPY")).toBe(0);
    expect(minorUnits("VND")).toBe(0);
    expect(minorUnits("KWD")).toBe(3);
    expect(minorUnits("bhd")).toBe(3);
  });

  it("computes line amounts and percentages to the currency's minor units", () => {
    expect(lineAmount("18.400", "1234.567", "USD")).toBe("22716.03");
    expect(lineAmount("3", "1999.9995", "KWD")).toBe("5999.999");
    expect(lineAmount("120", "1450.5", "JPY")).toBe("174060");
    expect(percentOf("10000.00", "18", "INR")).toBe("1800.00");
    expect(percentOf("333.33", "5", "EUR")).toBe("16.67");
  });

  it("splits money into major and minor parts", () => {
    expect(splitMoney("12450.5", "USD")).toEqual({ negative: false, major: BigInt(12450), minor: BigInt(50), digits: 2 });
    expect(splitMoney("1234.5678", "KWD")).toEqual({ negative: false, major: BigInt(1234), minor: BigInt(568), digits: 3 });
    expect(splitMoney("-99.995", "EUR")).toEqual({ negative: true, major: BigInt(100), minor: BigInt(0), digits: 2 });
  });
});

describe("formatDecimal", () => {
  it("groups by locale and keeps exact fraction digits", () => {
    expect(formatDecimal("1234567.5", 2, "en-US")).toBe("1,234,567.50");
    expect(formatDecimal("1234567.5", 2, "de-DE")).toBe("1.234.567,50");
    expect(formatDecimal("1234567.5", 2, "en-IN")).toBe("12,34,567.50");
    expect(formatDecimal("9999999999999999.99", 2, "en-US")).toBe("9,999,999,999,999,999.99");
  });

  it("uses western digits for Arabic documents", () => {
    expect(formatDecimal("1234.5", 2, "ar-u-nu-latn")).toMatch(/^1.?234.50$/);
  });

  it("formats negatives with a minus sign or parentheses", () => {
    expect(formatDecimal("-12.3", 2, "en-US")).toBe("−12.30");
    expect(formatDecimal("-12.3", 2, "en-US", { parens: true })).toBe("(12.30)");
  });

  it("formats with the currency's own decimals", () => {
    expect(formatAmount("1234.5", "KWD", "en-US")).toBe("1,234.500");
    expect(formatAmount("1234.5", "JPY", "en-US")).toBe("1,235");
    expect(formatAmount("1234.5", "USD", "en-US")).toBe("1,234.50");
  });
});
