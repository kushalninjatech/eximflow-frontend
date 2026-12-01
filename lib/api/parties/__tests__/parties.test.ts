import { beforeEach, describe, expect, it } from "vitest";
import { partiesApi, resetPartiesMock } from "../index";

describe("parties mock adapter", () => {
  beforeEach(() => resetPartiesMock());

  it("lists with counts per type and filters by type and search", async () => {
    const all = await partiesApi.list({});
    expect(all.counts.all).toBe(all.items.length);
    expect(all.counts.customer).toBe(9);
    expect(all.counts.carrier).toBe(2);
    const banks = await partiesApi.list({ type: "bank" });
    expect(banks.items.map((p) => p.name)).toEqual(["Coastal Bank · Trade Services"]);
    const byId = await partiesApi.list({ q: "DE811204556" });
    expect(byId.items.map((p) => p.id)).toEqual(["rhein-chemie"]);
  });

  it("carries identifiers as labelled data from the country pack", async () => {
    const p = await partiesApi.get("gujarat-solvents");
    expect(p.identifiers).toEqual([
      { label: "GSTIN", value: "24AACCG4421K1Z8" },
      { label: "PAN", value: "AACCG4421K" },
    ]);
    expect((await partiesApi.get("savannah-auto-parts")).identifiers[0].label).toBe("EIN");
  });

  it("confirming a learned fact puts it in use and settles the linked rule", async () => {
    const mem = await partiesApi.memory("rhein-chemie");
    const notify = mem.find((m) => m.text.startsWith("Notify party"))!;
    expect(notify.status).toBe("proposed");
    const before = await partiesApi.get("rhein-chemie");
    expect(before.memory_pending).toBe(2);
    expect(before.document_rules.find((r) => r.memory_id === notify.id)?.source).toBe("Learned · confirm below");

    const res = await partiesApi.confirmMemory(notify.id);
    expect(res.status).toBe("confirmed");
    const after = await partiesApi.get("rhein-chemie");
    expect(after.memory_pending).toBe(1);
    expect(after.document_rules.find((r) => r.memory_id === notify.id)?.source).toBe("Learned · confirmed");
    await expect(partiesApi.rejectMemory(notify.id)).rejects.toThrow(/already decided/);
  });

  it("rejecting a learned fact drops the rule that depended on it", async () => {
    const mem = await partiesApi.memory("rhein-chemie");
    const notify = mem.find((m) => m.text.startsWith("Notify party"))!;
    await partiesApi.rejectMemory(notify.id);
    const after = await partiesApi.get("rhein-chemie");
    expect(after.document_rules.some((r) => r.memory_id === notify.id)).toBe(false);
    expect((await partiesApi.memory("rhein-chemie")).find((m) => m.id === notify.id)?.status).toBe("rejected");
  });

  it("PATCH adds a document rule", async () => {
    const p = await partiesApi.get("maersk");
    const next = await partiesApi.update("maersk", {
      document_rules: [...p.document_rules.map((r) => ({ id: r.id, text: r.text })), { text: "SI by email to the booking desk" }],
    });
    expect(next.document_rules).toHaveLength(p.document_rules.length + 1);
    expect(next.document_rules.at(-1)).toMatchObject({ text: "SI by email to the booking desk", source: "Set by you" });
    expect(next.document_rules[0].source).toBe(p.document_rules[0].source);
  });
});
