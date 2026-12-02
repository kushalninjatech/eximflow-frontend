import { describe, expect, it } from "vitest";
import { acknowledgeIssues, CAPABILITIES, cargoReadyIssues, inviteExpired, invoiceState, isLatePromise, milestoneIssues, nextMilestones, uploadIssues, validateExternalUser, viewerFormatLocale } from "../logic";
import type { PortalMilestone } from "../types";

const codes = (xs: { code: string }[]) => xs.map((x) => x.code);
const NOW = Date.parse("2026-12-02T10:00:00Z");

describe("outside accounts", () => {
  const base = { email: "a@b.example", name: "A", kind: "forwarder" as const, party_id: "p", access: { mode: "all_for_party" as const, shipment_ids: [], purchase_order_ids: [] } };
  it("validates email, name, company role and picked records", () => {
    expect(validateExternalUser(base, ["freight_forwarder"])).toEqual([]);
    expect(codes(validateExternalUser({ ...base, email: "x" }, ["freight_forwarder"]))).toEqual(["email_invalid"]);
    expect(codes(validateExternalUser(base, ["customer"]))).toEqual(["party_role_mismatch"]);
    expect(codes(validateExternalUser({ ...base, access: { mode: "selected", shipment_ids: [], purchase_order_ids: [] } }, ["freight_forwarder"]))).toEqual(["access_required"]);
    expect(codes(validateExternalUser({ ...base, kind: "supplier", access: { mode: "selected", shipment_ids: ["s"], purchase_order_ids: [] } }, ["supplier"]))).toEqual(["access_required", "records_not_for_kind"]);
  });

  it("invitations expire", () => {
    expect(inviteExpired({ status: "invited", invite_expires_at: "2026-12-01T00:00:00Z" }, NOW)).toBe(true);
    expect(inviteExpired({ status: "active", invite_expires_at: "2026-12-01T00:00:00Z" }, NOW)).toBe(false);
  });
});

describe("uploads and milestones", () => {
  it("each kind uploads its own documents within the limits", () => {
    const pdf = { name: "a.pdf", size: 1000, type: "application/pdf" };
    expect(uploadIssues("cha", { kind: "checklist", file: pdf })).toEqual([]);
    expect(codes(uploadIssues("cha", { kind: "bl_draft", file: pdf }))).toEqual(["kind_not_allowed"]);
    expect(codes(uploadIssues("buyer", { kind: "other", file: pdf }))).toEqual(["kind_not_allowed"]);
    expect(codes(uploadIssues("supplier", { kind: "coa", file: { name: "a.zip", size: 30 * 1024 * 1024, type: "application/zip" } }))).toEqual(["file_too_large", "file_type"]);
  });

  const existing: PortalMilestone[] = [
    { code: "GATE_IN", planned_at: null, actual_at: "2026-11-28T08:00:00Z", location: null, recorded_by: null, note: null },
    { code: "LOADED", planned_at: null, actual_at: null, location: null, recorded_by: null, note: null },
    { code: "ARRIVED", planned_at: null, actual_at: null, location: null, recorded_by: null, note: null },
  ];

  it("milestones: allowed codes, not in the future, in journey order, corrections need a note", () => {
    expect(milestoneIssues("forwarder", { code: "LOADED", actual_at: "2026-11-29T08:00:00Z" }, existing, NOW)).toEqual([]);
    expect(codes(milestoneIssues("cha", { code: "LOADED", actual_at: "2026-11-29T08:00:00Z" }, existing, NOW))).toEqual(["code_not_allowed"]);
    expect(codes(milestoneIssues("forwarder", { code: "LOADED", actual_at: "2026-12-03T08:00:00Z" }, existing, NOW))).toEqual(["time_in_future"]);
    expect(codes(milestoneIssues("forwarder", { code: "LOADED", actual_at: "2026-11-27T08:00:00Z" }, existing, NOW))).toEqual(["out_of_order"]);
    expect(codes(milestoneIssues("forwarder", { code: "GATE_IN", actual_at: "2026-11-28T09:00:00Z" }, existing, NOW))).toEqual(["correction_note_required"]);
    expect(milestoneIssues("forwarder", { code: "GATE_IN", actual_at: "2026-11-28T09:00:00Z", note: "Terminal time, not ours" }, existing, NOW)).toEqual([]);
    expect(nextMilestones("forwarder", existing)).not.toContain("GATE_IN");
    expect(CAPABILITIES.buyer.milestone_codes).toEqual([]);
  });
});

describe("purchase orders and invoices", () => {
  it("acknowledge once; accept needs a future date; decline needs a reason", () => {
    expect(acknowledgeIssues({ status: "sent" }, { decision: "accept", promised_date: "2026-12-20" }, "2026-12-02")).toEqual([]);
    expect(codes(acknowledgeIssues({ status: "sent" }, { decision: "accept", promised_date: "2026-11-20" }, "2026-12-02"))).toEqual(["promised_date_past"]);
    expect(codes(acknowledgeIssues({ status: "sent" }, { decision: "decline", reason: "no" }))).toEqual(["reason_required"]);
    expect(codes(acknowledgeIssues({ status: "acknowledged" }, { decision: "accept", promised_date: "2026-12-20" }))).toEqual(["not_open"]);
    expect(isLatePromise("2026-12-10", "2026-12-12")).toBe(true);
  });

  it("cargo ready after acceptance, with the CoA, sane packages and weight", () => {
    const po = { status: "acknowledged" as const, acknowledged_at: "2026-11-20T00:00:00Z", coa_required: true, coa_uploaded: true };
    expect(cargoReadyIssues(po, { ready_on: "2026-12-05", packages: 320, gross_weight_kg: "8320.5" }, "2026-12-02")).toEqual([]);
    expect(codes(cargoReadyIssues({ ...po, status: "sent" }, { ready_on: "2026-12-05" }))).toEqual(["not_acknowledged"]);
    expect(codes(cargoReadyIssues({ ...po, coa_uploaded: false }, { ready_on: "2026-12-05" }, "2026-12-02"))).toEqual(["coa_required"]);
    expect(codes(cargoReadyIssues(po, { ready_on: "2026-11-01", packages: 0, gross_weight_kg: "-1" }, "2026-12-02"))).toEqual(["ready_before_ack", "packages_invalid", "weight_invalid"]);
  });

  it("invoice balance and status in exact decimals", () => {
    const usd = (a: string) => ({ amount: a, currency: "USD" });
    expect(invoiceState({ amount: usd("154300.00"), paid: usd("100000.00"), due_on: "2026-11-22" }, "2026-12-02")).toEqual({ balance: usd("54300.00"), status: "overdue" });
    expect(invoiceState({ amount: usd("10.10"), paid: usd("10.10"), due_on: "2026-11-22" }, "2026-12-02")).toEqual({ balance: usd("0.00"), status: "paid" });
    expect(invoiceState({ amount: usd("100"), paid: usd("0.01"), due_on: "2026-12-22" }, "2026-12-02").status).toBe("partly_paid");
    expect(invoiceState({ amount: usd("100"), paid: usd("0"), due_on: "2026-12-22" }, "2026-12-02").status).toBe("open");
  });
});

describe("viewer format locale", () => {
  it("keeps the viewer's own tag when it speaks the page's language", () => {
    expect(viewerFormatLocale("en", "en-GB", "en-US")).toBe("en-GB");
    expect(viewerFormatLocale("de", "de-AT")).toBe("de-AT");
    expect(viewerFormatLocale("en", "zh-CN", "en-US")).toBe("en-US");
  });
  it("never mixes another language's dates into the page: page language, viewer's region", () => {
    expect(viewerFormatLocale("en", "de-DE")).toBe("en-DE");
    expect(viewerFormatLocale("en", "zh", "zh-CN")).toBe("en-CN");
    expect(viewerFormatLocale("en", "zh")).toBe("en");
    expect(viewerFormatLocale("en-XA", "pt-BR")).toBe("en-BR");
  });
  it("falls back to the page language when the tag is unusable", () => {
    expect(viewerFormatLocale("fr", "not a tag!")).toBe("fr");
  });
});
