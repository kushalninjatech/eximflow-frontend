import { describe, expect, it } from "vitest";
import { compareMoney, convertMoney, fromMinor, isPositiveAmount, subtractMoney, sumMoney, toMinor } from "../money";

describe("exact money arithmetic", () => {
  it("adds decimal strings without float error", () => {
    expect(sumMoney([{ amount: "0.1", currency: "USD" }, { amount: "0.2", currency: "USD" }], "USD")).toEqual({ amount: "0.3000", currency: "USD" });
  });

  it("sums large amounts exactly", () => {
    const items = Array.from({ length: 1000 }, () => ({ amount: "9007199254740.9931", currency: "USD" }));
    expect(sumMoney(items, "USD").amount).toBe("9007199254740993.1000");
  });

  it("refuses to add different currencies", () => {
    expect(() => sumMoney([{ amount: "1", currency: "USD" }, { amount: "1", currency: "EUR" }], "USD")).toThrow(/without a converted figure/);
  });

  it("round-trips minor units, including negatives", () => {
    expect(fromMinor(toMinor("-12.5"))).toBe("-12.5000");
    expect(toMinor("84600")).toBe(BigInt(846000000));
    expect(() => toMinor("1e5")).toThrow();
  });

  it("subtracts and compares", () => {
    expect(subtractMoney({ amount: "56300", currency: "USD" }, { amount: "56255", currency: "USD" }).amount).toBe("45.0000");
    expect(compareMoney({ amount: "10.00", currency: "USD" }, { amount: "10", currency: "USD" })).toBe(0);
    expect(compareMoney({ amount: "9.99", currency: "USD" }, { amount: "10", currency: "USD" })).toBe(-1);
  });

  it("converts with an explicit rate and rounds half-up to cents", () => {
    expect(convertMoney({ amount: "72000", currency: "EUR" }, "1.0850", "USD")).toEqual({ amount: "78120.0000", currency: "USD" });
    expect(convertMoney({ amount: "0.05", currency: "EUR" }, "1.0850", "USD").amount).toBe("0.0500");
    expect(convertMoney({ amount: "0.25", currency: "EUR" }, "1.0850", "USD").amount).toBe("0.2700");
  });

  it("validates form amounts", () => {
    expect(isPositiveAmount("100.50")).toBe(true);
    expect(isPositiveAmount("0")).toBe(false);
    expect(isPositiveAmount("abc")).toBe(false);
  });
});
