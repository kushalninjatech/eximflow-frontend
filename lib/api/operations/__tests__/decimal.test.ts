import { describe, expect, it } from "vitest";
import { decAdd, decCmp, decIsZero, decNormalize, decRound, decSub, decSum, decTimesInt, isDecimal } from "../decimal";

describe("exact decimals", () => {
  it("adds without float error and keeps the larger scale", () => {
    expect(decAdd("0.1", "0.2")).toBe("0.3");
    expect(decAdd("1.50", "2.125")).toBe("3.625");
    expect(decAdd("1840000.0000", "212000.0000")).toBe("2052000.0000");
    expect(decSum(["0.10", "0.20", "0.30"])).toBe("0.60");
    expect(decSum([])).toBe("0");
  });

  it("subtracts into negatives and back", () => {
    expect(decSub("21400.00", "42800.00")).toBe("-21400.00");
    expect(decSub("-0.5", "-0.25")).toBe("-0.25");
    expect(decAdd("-1.00", "1")).toBe("0.00");
  });

  it("compares across scales", () => {
    expect(decCmp("10", "9.99")).toBe(1);
    expect(decCmp("1.000", "1")).toBe(0);
    expect(decCmp("-3", "2")).toBe(-1);
    expect(decIsZero("0.0000")).toBe(true);
  });

  it("rounds half away from zero, multiplies by counts, normalizes", () => {
    expect(decRound("2.345", 2)).toBe("2.35");
    expect(decRound("-2.345", 2)).toBe("-2.35");
    expect(decRound("2.344", 2)).toBe("2.34");
    expect(decRound("7", 2)).toBe("7.00");
    expect(decTimesInt("12.50", 3)).toBe("37.50");
    expect(decNormalize("12.5000")).toBe("12.5");
    expect(decNormalize("3.000")).toBe("3");
    expect(decNormalize("100")).toBe("100");
  });

  it("refuses what isn't a decimal string", () => {
    expect(isDecimal("1e5")).toBe(false);
    expect(isDecimal("12.")).toBe(false);
    expect(isDecimal("-0.5")).toBe(true);
    expect(() => decAdd("abc", "1")).toThrow();
    expect(() => decTimesInt("1", 1.5)).toThrow();
  });
});
