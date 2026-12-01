import { beforeEach, describe, expect, it } from "vitest";
import { resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { billingMock as m, extraSeatCost, extraSeats, seatAvailable, trialDaysLeft, usagePct, usageTone } from "@/lib/api/billing";

beforeEach(() => resetSetupMocks());

describe("billing", () => {
  it("meters seats and usage", async () => {
    const b = await m.overview();
    expect(b.seats.used).toBe(11);
    expect(extraSeats(b)).toBe(1);
    expect(extraSeatCost(b)).toEqual({ amount: "29.00", currency: "USD" });
    expect(usagePct(b.usage.shipments_used, b.usage.shipments_included)).toBe(76);
    expect(usageTone(84)).toBe("warn");
    expect(usageTone(100)).toBe("block");
    expect(seatAvailable(b)).toBe(true);
    expect(trialDaysLeft({ status: "trialing", trial_ends_at: new Date(Date.now() + 3.5 * 86_400_000).toISOString() })).toBe(4);
  });
  it("pages invoices; owner only", async () => {
    const p = await m.invoices();
    expect(p.items).toHaveLength(6);
    expect(p.next_cursor).toBe("6");
    setMockActor({ role: "admin" });
    expect((await fails(m.overview())).status).toBe(403);
  });
});
