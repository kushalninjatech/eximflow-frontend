import { beforeEach, describe, expect, it } from "vitest";
import { etagFor } from "@/lib/api/core";
import { resetSetupMocks, setMockActor } from "@/lib/api/setup/mock-kit";
import { fails } from "@/lib/api/setup/__tests__/helpers";
import { approvalLimitsMock as m, canApproveAlone, effectiveLimit, marginBelowFloor, toUpdate, validateLimits } from "@/lib/api/approval-limits";

beforeEach(() => resetSetupMocks());

const sales = { role: "sales" as const, approval_limit_amount: null, approval_limit_currency: null };

describe("approval limit guards", () => {
  it("picks the member's own limit, then the role's", async () => {
    const limits = await m.get();
    expect(effectiveLimit(sales, limits)).toEqual({ limit: { amount: "20000.00", currency: "USD" }, source: "role" });
    expect(effectiveLimit({ ...sales, approval_limit_amount: "5000", approval_limit_currency: "EUR" }, limits).source).toBe("member");
    expect(effectiveLimit({ ...sales, role: "owner" }, limits).source).toBe("owner");
    expect(effectiveLimit({ ...sales, role: "viewer" }, limits).source).toBe("none");
  });
  it("decides with exact decimals and the owner threshold", async () => {
    const limits = await m.get();
    expect(canApproveAlone(sales, { amount: "20000.00", currency: "USD" }, limits)).toEqual({ ok: true });
    expect(canApproveAlone(sales, { amount: "20000.01", currency: "USD" }, limits)).toMatchObject({ ok: false, reason: "over_limit" });
    expect(canApproveAlone(sales, { amount: "100", currency: "EUR" }, limits)).toMatchObject({ reason: "currency_mismatch" });
    expect(canApproveAlone({ ...sales, role: "finance" }, { amount: "50000", currency: "USD" }, limits, "payment")).toMatchObject({ reason: "owner_threshold" });
    expect(canApproveAlone({ ...sales, role: "owner" }, { amount: "9999999", currency: "USD" }, limits, "payment")).toEqual({ ok: true });
  });
  it("checks margin floors and the form", () => {
    expect(marginBelowFloor("7.99", "8.00")).toMatch(/below the workspace's floor/);
    expect(marginBelowFloor("8", "8.00")).toBeNull();
    const e = validateLimits({ role_limits: [{ role: "owner", amount: "1", currency: "USD" }, { role: "sales", amount: "-1", currency: "USD" }, { role: "sales", amount: "5", currency: "usd" }], margin_floor_pct: "100" });
    expect(Object.keys(e).sort()).toEqual(["margin_floor_pct", "role_limits.0.role", "role_limits.1.amount", "role_limits.2.currency", "role_limits.2.role"]);
  });
});

describe("approval limits mock adapter", () => {
  it("saves the whole object against its version", async () => {
    const current = await m.get();
    const body = { ...toUpdate(current), margin_floor_pct: "10" };
    const saved = await m.set(body, etagFor(current.version));
    expect(saved).toMatchObject({ margin_floor_pct: "10", version: current.version + 1 });
    expect((await fails(m.set(body, etagFor(current.version)))).status).toBe(412);
    const cleared = await m.set({ role_limits: [] }, etagFor(saved.version));
    expect(cleared).toMatchObject({ role_limits: [], margin_floor_pct: null, payment_threshold: null });
  });
  it("needs settings:manage and finance:write to change; finance may read", async () => {
    setMockActor({ role: "admin" });
    const current = await m.get();
    expect((await fails(m.set(toUpdate(current), etagFor(current.version)))).status).toBe(403);
    setMockActor({ role: "finance" });
    expect((await m.get()).version).toBe(current.version);
    setMockActor({ role: "sales" });
    expect((await fails(m.get())).status).toBe(403);
  });
});
