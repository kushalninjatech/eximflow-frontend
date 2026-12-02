import { describe, expect, it } from "vitest";
import { Dec, dec, decOrNull, max, min, sum } from "../decimal";

describe("Dec", () => {
  it("parses plain decimals and refuses everything else", () => {
    expect(dec("1234.50").toString()).toBe("1234.5");
    expect(dec("-0.25").toFixed(2)).toBe("-0.25");
    expect(dec(".5").toString()).toBe("0.5");
    expect(dec("7.").toString()).toBe("7");
    expect(() => dec("1,000")).toThrow();
    expect(() => dec("1e3")).toThrow();
    expect(() => dec("")).toThrow();
    expect(() => dec(Number.NaN)).toThrow();
    expect(Dec.isDecimal("12.3")).toBe(true);
    expect(Dec.isDecimal("abc")).toBe(false);
  });

  it("adds, subtracts and multiplies exactly (no float drift)", () => {
    expect(dec("0.1").add("0.2").toString()).toBe("0.3");
    expect(dec("19000").mul("2.98").toFixed(2)).toBe("56620.00");
    expect(dec("1.0005").mul("3").toString()).toBe("3.0015");
    expect(dec("10").sub("10.01").toString()).toBe("-0.01");
    expect(sum(["1.10", "2.20", "3.30"]).toFixed(2)).toBe("6.60");
  });

  it("divides to a fixed precision and rounds half-up away from zero", () => {
    expect(dec("1").div("3").round(4).toString()).toBe("0.3333");
    expect(dec("2").div("3").round(4).toString()).toBe("0.6667");
    expect(dec("-2").div("3").round(2).toString()).toBe("-0.67");
    expect(dec("2.5").round(0).toString()).toBe("3");
    expect(dec("-2.5").round(0).toString()).toBe("-3");
    expect(dec("1.005").round(2).toString()).toBe("1.01");
    expect(() => dec("1").div("0")).toThrow();
  });

  it("formats with toFixed and trims with toString", () => {
    expect(dec("125000").toFixed(0)).toBe("125000");
    expect(dec("12.3456").toFixed(3)).toBe("12.346");
    expect(dec("0.000").toString()).toBe("0");
    expect(dec("-0.001").toFixed(2)).toBe("0.00");
    expect(JSON.stringify({ v: dec("1.50") })).toBe('{"v":"1.5"}');
  });

  it("compares across scales", () => {
    expect(dec("1.50").eq("1.5")).toBe(true);
    expect(dec("2").gt("1.999")).toBe(true);
    expect(min("3", "2.5").toString()).toBe("2.5");
    expect(max("3", "2.5").toString()).toBe("3");
    expect(dec("1.005").hasMoreDigitsThan(2)).toBe(true);
    expect(dec("1.50").hasMoreDigitsThan(2)).toBe(false);
  });

  it("decOrNull keeps empties empty", () => {
    expect(decOrNull(null)).toBeNull();
    expect(decOrNull("")).toBeNull();
    expect(decOrNull("4")?.toString()).toBe("4");
  });
});
