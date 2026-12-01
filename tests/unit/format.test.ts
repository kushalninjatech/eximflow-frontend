import { describe, expect, it } from "vitest";
import { formatClock, formatConfidence, formatDuration, formatMoney, formatMoneyCompact } from "@/lib/format";

describe("format", () => {
  it("formats exact money from decimal strings", () => {
    expect(formatMoney({ amount: "64200.0000", currency: "USD" })).toBe("$64,200.00");
    expect(formatMoney({ amount: "-12.5", currency: "EUR" })).toBe("−€12.50");
    expect(formatMoney({ amount: "1250000", currency: "INR" }, { decimals: 0 })).toBe("₹12,50,000");
  });

  it("formats compact money", () => {
    expect(formatMoneyCompact({ amount: "1840000", currency: "USD" })).toBe("$1.84M");
    expect(formatMoneyCompact({ amount: "212000", currency: "USD" })).toBe("$212K");
    expect(formatMoneyCompact({ amount: "420000", currency: "INR" })).toBe("₹4.2L");
  });

  it("formats durations and overdue", () => {
    const m = 60_000;
    expect(formatDuration(14 * 60 * m + 10 * m)).toBe("14h 10m");
    expect(formatDuration(28 * 60 * m)).toBe("1d 4h");
    expect(formatDuration(-3 * 24 * 60 * m)).toBe("overdue 3d");
    expect(formatClock((14 * 3600 + 10 * 60 + 22) * 1000)).toBe("14:10:22");
  });

  it("states confidence as a plain percentage", () => {
    expect(formatConfidence(0.973)).toBe("97% confident");
  });
});
