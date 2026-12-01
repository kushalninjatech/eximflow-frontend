import { describe, expect, it } from "vitest";
import { totalsByCurrency } from "../incentives";

describe("incentive totals", () => {
  it("sums each currency exactly and never mixes them", () => {
    expect(
      totalsByCurrency([
        { amount: "210000.10", currency: "INR" },
        { amount: "140000.20", currency: "INR" },
        { amount: "500", currency: "USD" },
      ]),
    ).toEqual([
      { amount: "350000.3000", currency: "INR" },
      { amount: "500.0000", currency: "USD" },
    ]);
  });
});
