import { describe, expect, it } from "vitest";
import { add, cmp, div, fromUnits, isDecimal, minorUnits, mul, round, sub, sum, toUnits, trimDecimal } from "@/lib/api/setup/decimal";

describe("decimal", () => {
  it("parses and formats without floats", () => {
    expect(isDecimal("1,075.50")).toBe(true);
    expect(isDecimal(".5")).toBe(true);
    expect(isDecimal("1e5")).toBe(false);
    expect(isDecimal("")).toBe(false);
    expect(fromUnits(toUnits("1,075.505"), 2)).toBe("1075.51");
    expect(round("-2.345", 2)).toBe("-2.35");
    expect(round("-0.001", 2)).toBe("0.00");
    expect(trimDecimal("83.330000")).toBe("83.33");
  });
  it("adds, subtracts, multiplies and divides exactly", () => {
    expect(add("0.1", "0.2")).toBe("0.3");
    expect(sub("10", "0.01")).toBe("9.99");
    expect(mul("19.99", "3")).toBe("59.97");
    expect(mul("2.675", "1", 2)).toBe("2.68");
    expect(mul("-1.005", "1", 2)).toBe("-1.01");
    expect(div("1", "3", 4)).toBe("0.3333");
    expect(div("2", "3", 4)).toBe("0.6667");
    expect(div("-2", "3", 2)).toBe("-0.67");
    expect(() => div("1", "0")).toThrow(/zero/);
    expect(sum(["1.10", "2.205", "3"], 2)).toBe("6.31");
    expect(cmp("10.0", "10")).toBe(0);
    expect(cmp("9.99", "10")).toBe(-1);
  });
  it("knows minor units", () => {
    expect(minorUnits("jpy")).toBe(0);
    expect(minorUnits("KWD")).toBe(3);
    expect(minorUnits("INR")).toBe(2);
  });
});
