import { describe, expect, it } from "vitest";
import { add, compare, fromUnits, multiply, sumMoney, sumMoneyByCurrency, toUnits } from "../decimal";

describe("decimal", () => {
  it("parses and prints without float drift", () => {
    expect(fromUnits(toUnits("0.1") + toUnits("0.2"))).toBe("0.30");
    expect(add(["0.1", "0.2"])).toBe("0.30");
    expect(add(["1840000.0000", "-0.01"])).toBe("1839999.99");
  });

  it("multiplies exactly and rounds half-up to cents", () => {
    expect(multiply("10000", "9.60")).toBe("96000.00");
    expect(multiply("19000", "2.98")).toBe("56620.00");
    expect(multiply("6400", "6.40")).toBe("40960.00");
    expect(multiply("3", "0.335")).toBe("1.01"); // 1.005 → 1.01
    expect(multiply("-3", "0.335")).toBe("-1.01");
  });

  it("rejects non-decimals", () => {
    expect(() => toUnits("1,075")).toThrow();
    expect(() => toUnits("abc")).toThrow();
  });

  it("compares", () => {
    expect(compare("98258.00", "98258")).toBe(0);
    expect(compare("1.5", "1.49")).toBe(1);
  });

  it("sums money per currency and refuses mixed sums", () => {
    expect(sumMoneyByCurrency([{ amount: "118200.00", currency: "USD" }, { amount: "10.50", currency: "EUR" }, { amount: "45900.00", currency: "USD" }])).toEqual([
      { amount: "164100.00", currency: "USD" },
      { amount: "10.50", currency: "EUR" },
    ]);
    expect(() => sumMoney([{ amount: "1", currency: "EUR" }], "USD")).toThrow();
  });
});
