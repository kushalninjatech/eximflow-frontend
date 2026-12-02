import { describe, expect, it } from "vitest";
import { add, addMoney, compare, convert, div, fixed, isDecimal, money, mul, pctOf, ratioPct, sub, sumByCurrency, sumMoney, withUplift } from "../decimal";

describe("exact decimals", () => {
  it("adds, subtracts and multiplies without float error", () => {
    expect(add(["0.1", "0.2"])).toBe("0.30");
    expect(sub("10", "0.01")).toBe("9.99");
    expect(mul("19000", "2.98")).toBe("56620.00");
    expect(mul("0.1", "0.1", 4)).toBe("0.0100");
  });

  it("divides with half-away-from-zero rounding and refuses zero", () => {
    expect(div("100", "3", 4)).toBe("33.3333");
    expect(div("2", "3", 2)).toBe("0.67");
    expect(div("-2", "3", 2)).toBe("-0.67");
    expect(() => div("1", "0")).toThrow();
  });

  it("percentages, uplift and ratios", () => {
    expect(pctOf("125000", "0.35")).toBe("437.50");
    expect(pctOf("110000", "0.0750")).toBe("82.50");
    expect(withUplift("100000", "10")).toBe("110000.00");
    expect(ratioPct("25", "200")).toBe("12.50");
    expect(ratioPct("1", "0")).toBeNull();
  });

  it("compares and validates", () => {
    expect(compare("1.50", "1.5")).toBe(0);
    expect(compare("-1", "0")).toBe(-1);
    expect(isDecimal("12.5")).toBe(true);
    expect(isDecimal("1,200")).toBe(false);
    expect(isDecimal("1e3")).toBe(false);
    expect(fixed("12")).toBe("12.00");
  });

  it("money keeps each currency's minor units and never mixes currencies", () => {
    expect(money("1500.4", "JPY")).toEqual({ amount: "1500", currency: "JPY" });
    expect(money("1.2345", "KWD")).toEqual({ amount: "1.235", currency: "KWD" });
    expect(addMoney(money("10", "USD"), money("2.5", "USD"))).toEqual({ amount: "12.50", currency: "USD" });
    expect(() => addMoney(money("10", "USD"), money("1", "EUR"))).toThrow();
    expect(() => sumMoney([money("1", "USD"), money("1", "EUR")], "USD")).toThrow();
    expect(sumByCurrency([money("1", "USD"), money("2", "EUR"), money("3", "USD")])).toEqual([money("4", "USD"), money("2", "EUR")]);
    expect(convert(money("100", "USD"), "84.12", "INR")).toEqual({ amount: "8412.00", currency: "INR" });
  });
});
