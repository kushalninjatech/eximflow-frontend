import { describe, expect, it } from "vitest";
import { chargeQuantity, compareQuotes, landedCost, quoteActions, quoteDaysLeft, toFreightLines } from "../logic/freight";
import type { FreightQuote } from "../types";

type Charge = [FreightQuote["lines"][number]["charge_code"], FreightQuote["lines"][number]["side"], string, string, ("per_container" | "per_bl" | "per_shipment")?];

function quote(id: string, charges: Charge[], p: Partial<FreightQuote> = {}): FreightQuote {
  const count = p.container_count ?? 2;
  const cost = landedCost(
    charges.map(([code, side, unit_amount, currency, basis]) => ({ code, side, unit_amount, currency, basis: basis ?? "per_container", description: null })),
    count,
  );
  return {
    id,
    shipment_id: "s1",
    provider_party_id: `p-${id}`,
    provider_name: `Forwarder ${id}`,
    carrier_name: null,
    origin: "INMUN",
    destination: "AEJEA",
    equipment: "20GP",
    container_count: count,
    lines: toFreightLines(cost.lines),
    totals: cost.totals,
    by_side: cost.by_side,
    landed: cost.landed,
    pricing_issues: cost.issues,
    transit_days: null,
    free_days_origin: null,
    free_days_destination: null,
    per_diem: null,
    valid_until: "2026-12-20",
    status: "received",
    source: "manual",
    source_message_id: null,
    needs_review: false,
    confidence: null,
    evidence: [],
    notes: null,
    received_at: "2026-12-01T00:00:00Z",
    request_approval_id: null,
    booking_approval_id: null,
    created_at: "2026-11-30T00:00:00Z",
    version: 1,
    ...p,
  };
}

const TODAY = "2026-12-02";

describe("landed cost", () => {
  it("multiplies per-container charges, counts per-BL once, rounds each line once", () => {
    const c = landedCost(
      [
        { code: "OCEAN", side: "freight", unit_amount: "420.005", currency: "USD", basis: "per_container", description: null },
        { code: "DOC", side: "origin", unit_amount: "35", currency: "USD", basis: "per_bl", description: null },
        { code: "THC", side: "destination", unit_amount: "140", currency: "USD", basis: "per_container", description: null },
      ],
      2,
    );
    expect(c.lines.map((l) => [l.code, l.quantity, l.amount])).toEqual([
      ["OCEAN", 2, "840.01"],
      ["DOC", 1, "35.00"],
      ["THC", 2, "280.00"],
    ]);
    expect(c.landed).toEqual({ amount: "1155.01", currency: "USD" });
    expect(c.by_side.freight).toEqual([{ amount: "840.01", currency: "USD" }]);
    expect(c.issues).toEqual([]);
  });

  it("has no single landed cost across currencies or without ocean freight", () => {
    const c = landedCost(
      [
        { code: "THC", side: "origin", unit_amount: "100", currency: "USD", description: null },
        { code: "DO", side: "destination", unit_amount: "80", currency: "EUR", description: null },
      ],
      1,
    );
    expect(c.landed).toBeNull();
    expect(c.issues).toEqual(["no_ocean_freight", "mixed_currency"]);
    expect(landedCost([], 1).issues).toEqual(["no_ocean_freight", "no_total"]);
    expect(() => chargeQuantity("per_container", 0)).toThrow();
  });
});

describe("comparison", () => {
  it("values extra free days with the per diem and recommends the best value", () => {
    const a = quote("a", [["OCEAN", "freight", "420", "USD"], ["THC", "origin", "160", "USD"]], { transit_days: 5, free_days_destination: 14, per_diem: { amount: "35.00", currency: "USD" } });
    const b = quote("b", [["OCEAN", "freight", "380", "USD"], ["THC", "origin", "160", "USD"]], { transit_days: 6, free_days_destination: 7 });
    const c = compareQuotes([a, b], { today: TODAY });
    expect(c.currency).toBe("USD");
    expect(c.baseline_free_days).toBe(7);
    const ca = c.quotes.find((q) => q.quote.id === "a")!;
    const cb = c.quotes.find((q) => q.quote.id === "b")!;
    // a: 1160 landed − 7 extra days × 35 × 2 containers = 670 adjusted; b: 1080.
    expect(ca.landed).toEqual({ amount: "1160.00", currency: "USD" });
    expect(ca.free_days_value).toEqual({ amount: "490.00", currency: "USD" });
    expect(ca.adjusted).toEqual({ amount: "670.00", currency: "USD" });
    expect(cb.adjusted).toEqual({ amount: "1080.00", currency: "USD" });
    expect(c.recommended_quote_id).toBe("a");
    expect(ca.tags).toEqual(["fastest", "most_free_days", "best_value"]);
    expect(cb.tags).toEqual(["cheapest"]);
    expect(c.recommendation[0]).toBe("Lowest cost once free days are counted.");
  });

  it("uses an assumed per diem only in the comparison's currency", () => {
    const a = quote("a", [["OCEAN", "freight", "500", "USD"]], { free_days_destination: 10 });
    const b = quote("b", [["OCEAN", "freight", "450", "USD"]], { free_days_destination: 4 });
    expect(compareQuotes([a, b], { today: TODAY }).recommended_quote_id).toBe("b");
    expect(compareQuotes([a, b], { today: TODAY, assumedPerDiem: { amount: "20", currency: "USD" } }).recommended_quote_id).toBe("a");
    expect(compareQuotes([a, b], { today: TODAY, assumedPerDiem: { amount: "20", currency: "EUR" } }).recommended_quote_id).toBe("b");
  });

  it("leaves out expired, unchecked, incomplete and other-currency quotes with the reason", () => {
    const ok1 = quote("ok1", [["OCEAN", "freight", "400", "USD"]]);
    const ok2 = quote("ok2", [["OCEAN", "freight", "410", "USD"]]);
    const eur = quote("eur", [["OCEAN", "freight", "300", "EUR"]]);
    const expired = quote("old", [["OCEAN", "freight", "100", "USD"]], { valid_until: "2026-11-30" });
    const review = quote("ai", [["OCEAN", "freight", "100", "USD"]], { needs_review: true });
    const noOcean = quote("thc", [["THC", "origin", "100", "USD"]]);
    const c = compareQuotes([ok1, ok2, eur, expired, review, noOcean], { today: TODAY });
    const ex = Object.fromEntries(c.quotes.map((q) => [q.quote.id, q.excluded]));
    expect(ex).toEqual({ ok1: null, ok2: null, eur: "other_currency", old: "expired", ai: "needs_review", thc: "no_ocean_freight" });
    expect(c.quotes.find((q) => q.quote.id === "ai")!.excluded_reason).toBe("Read by AI and not checked yet.");
    expect(c.recommended_quote_id).toBe("ok1");
  });

  it("breaks ties by transit time, then price, then age", () => {
    const slow = quote("slow", [["OCEAN", "freight", "400", "USD"]], { transit_days: 9 });
    const fast = quote("fast", [["OCEAN", "freight", "400", "USD"]], { transit_days: 6 });
    expect(compareQuotes([slow, fast], { today: TODAY }).recommended_quote_id).toBe("fast");
    const first = quote("first", [["OCEAN", "freight", "400", "USD"]]);
    const second = quote("second", [["OCEAN", "freight", "400", "USD"]]);
    expect(compareQuotes([first, second], { today: TODAY }).recommended_quote_id).toBe("first");
    expect(compareQuotes([], { today: TODAY }).recommended_quote_id).toBeNull();
  });
});

describe("quote helpers", () => {
  it("counts days to expiry and offers the actions its status allows", () => {
    expect(quoteDaysLeft({ valid_until: "2026-12-05" }, TODAY)).toBe(3);
    expect(quoteDaysLeft({ valid_until: null }, TODAY)).toBeNull();
    expect(quoteActions({ status: "received", needs_review: true, booking_approval_id: null, request_approval_id: null })).toEqual({ confirm: true, select: false, requestBooking: false, edit: true });
    expect(quoteActions({ status: "received", needs_review: false, booking_approval_id: null, request_approval_id: null }).select).toBe(true);
    expect(quoteActions({ status: "selected", needs_review: false, booking_approval_id: null, request_approval_id: "a" })).toEqual({ confirm: false, select: false, requestBooking: true, edit: false });
  });
});
