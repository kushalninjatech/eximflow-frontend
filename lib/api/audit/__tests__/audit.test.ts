import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { callOp, etagOf, setApiMode } from "@/lib/api/core";
import { fixtureId, resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { auditMock as m, auditToCsv, groupByDay, matchesAudit, showValue, subjectLabel } from "@/lib/api/audit";
import { bankAccountsMock } from "@/lib/api/bank-accounts";

beforeEach(() => resetSetupMocks());
afterEach(() => setApiMode(null));

describe("audit log", () => {
  it("lists newest first and needs audit:read for the whole workspace", async () => {
    const page = await m.list({ limit: 5 });
    expect(page.items).toHaveLength(5);
    expect(page.items[0].summary).toMatch(/default USD account/);
    setMockActor({ role: "sales" });
    expect((await fails(m.list())).status).toBe(403);
    expect((await m.list({ subject_type: "shipment", subject_id: fixtureId(57, 2) })).items).toHaveLength(1);
  });
  it("records every setup write with field diffs (masked bank numbers)", async () => {
    const acct = (await bankAccountsMock.list()).items.find((a) => a.currency === "INR")!;
    await bankAccountsMock.update(acct.id, { account_number: "50200099998888", label: "HDFC main" }, etagOf(acct));
    const [latest] = (await m.list({ subject_type: "company_bank_account" })).items;
    expect(latest.summary).toBe("Updated bank account HDFC main");
    expect(latest.diffs?.find((d) => d.field === "account_number")).toEqual({ field: "account_number", label: "Account number", masked: true });
    expect(latest.diffs?.find((d) => d.field === "label")).toMatchObject({ old: "HDFC current (INR)", new: "HDFC main" });
  });
  it("filters, groups and exports", async () => {
    const rows = (await m.list()).items;
    expect(rows.filter((e) => matchesAudit(e, { actor_type: "ai" })).length).toBe(2);
    expect(rows.filter((e) => matchesAudit(e, { q: "margin floor" })).length).toBe(1);
    expect(groupByDay(rows, "Asia/Kolkata").length).toBeGreaterThan(3);
    const csv = auditToCsv(rows.slice(0, 2), { [fixtureId(1, 5)]: "Fatima Al-Hashimi" });
    expect(csv.split("\n")[1]).toContain("Fatima Al-Hashimi,Bank account");
    expect(csv.split("\n")[2]).toContain("AI,Shipment");
    expect(showValue(null)).toBe("Not stated");
    expect(showValue(true)).toBe("Yes");
    expect(subjectLabel("company_registration")).toBe("Registration");
  });
  it("serves audit_log in mock mode", async () => {
    setApiMode("mock");
    expect((await callOp("audit_log", { query: { limit: 1 } })).items).toHaveLength(1);
  });
});
