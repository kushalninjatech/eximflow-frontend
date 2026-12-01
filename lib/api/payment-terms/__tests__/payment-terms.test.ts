import { beforeEach, describe, expect, it } from "vitest";
import { etagOf } from "@/lib/api/core";
import { fixtureId, resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { advancePercent, componentsProblem, creditDays, describeTerm, instalments, paymentTermsMock as m, remainingPercent, TERM_PRESETS } from "@/lib/api/payment-terms";

beforeEach(() => resetSetupMocks());

describe("payment term logic", () => {
  it("validates components like the server", () => {
    expect(componentsProblem([])).toBe("empty");
    expect(componentsProblem([{ kind: "advance", percent: "30" }])).toBe("total");
    expect(componentsProblem([{ kind: "da", percent: "100" }])).toBe("days_required");
    expect(componentsProblem([{ kind: "lc_sight", percent: "100", days: 30 }])).toBe("days_not_allowed");
    expect(componentsProblem([{ kind: "milestone", percent: "100", label: " " }])).toBe("label_required");
    expect(componentsProblem([{ kind: "advance", percent: "33.33" }, { kind: "advance", percent: "33.33" }, { kind: "advance", percent: "33.34" }])).toBeNull();
    for (const p of TERM_PRESETS) expect(componentsProblem(p.components)).toBeNull();
  });
  it("words terms like documents print them", () => {
    expect(describeTerm([{ kind: "advance", percent: "30.00" }, { kind: "open_account", percent: "70", days: 60, trigger: "bl_date" }])).toBe("30% advance; 70% open account 60 days from BL date");
    expect(describeTerm([{ kind: "da", percent: "100", days: 90 }])).toBe("100% D/A 90 days from BL date");
    expect(describeTerm([{ kind: "advance", percent: "20", trigger: "delivery" }, { kind: "milestone", percent: "80", label: "on sample approval" }])).toBe("20% advance before delivery; 80% on sample approval");
    expect(advancePercent([{ kind: "advance", percent: "20" }, { kind: "advance", percent: "10.5" }])).toBe("30.5");
    expect(creditDays([{ days: 30 }, { days: 90 }, {}])).toBe(90);
    expect(remainingPercent([{ percent: "30" }, { percent: "45.5" }])).toBe("24.5");
  });
  it("splits an amount into instalments that add up exactly", () => {
    const parts = instalments([{ kind: "advance", percent: "33.33" }, { kind: "advance", percent: "33.33" }, { kind: "open_account", percent: "33.34", days: 30 }], "1000.00", 2, { order: "2026-12-01", invoice_date: "2026-12-10" });
    expect(parts.map((p) => p.amount)).toEqual(["333.30", "333.30", "333.40"]);
    expect(parts.map((p) => p.due)).toEqual(["2026-12-01", "2026-12-01", "2027-01-09"]);
    expect(instalments([{ kind: "lc_sight", percent: "100" }], "12450.5", 2)[0]).toMatchObject({ amount: "12450.50", due: null });
  });
});

describe("payment terms mock adapter", () => {
  it("creates with derived wording, advance and credit days", async () => {
    const t = await m.create({ name: "20/80 D/A 45", components: [{ kind: "advance", percent: "20" }, { kind: "da", percent: "80", days: 45 }] });
    expect(t).toMatchObject({ description: "20% advance; 80% D/A 45 days from BL date", advance_percent: "20", credit_days: 45 });
    expect((await fails(m.create({ name: "20/80 d/a 45", components: [{ kind: "advance", percent: "100" }] }))).code).toBe("name_taken");
    expect((await fails(m.create({ name: "Bad", components: [{ kind: "advance", percent: "90" }] }))).code).toBe("total");
  });
  it("finance or settings may write; others may not", async () => {
    setMockActor({ role: "finance" });
    await m.create({ name: "Finance term", components: [{ kind: "advance", percent: "100" }] });
    setMockActor({ role: "sales" });
    expect((await fails(m.create({ name: "X", components: [{ kind: "advance", percent: "100" }] }))).status).toBe(403);
  });
  it("refuses archiving a term parties use", async () => {
    const used = await m.get(fixtureId(43, 2));
    const e = await fails(m.archive(used.id, etagOf(used)));
    expect(e.kind).toBe("has_dependents");
    expect(e.dependents[0].count).toBe(4);
    const free = await m.get(fixtureId(43, 6));
    await m.archive(free.id, etagOf(free));
    expect((await m.list()).items.some((t) => t.id === free.id)).toBe(false);
  });
  it("updates with a version check and re-derives wording", async () => {
    const t = await m.get(fixtureId(43, 5));
    const u = await m.update(t.id, { components: [{ kind: "open_account", percent: "100", days: 45 }] }, etagOf(t));
    expect(u.description).toBe("100% open account 45 days from invoice date");
    expect((await fails(m.update(t.id, { name: "x" }, etagOf(t)))).status).toBe(412);
  });
});
