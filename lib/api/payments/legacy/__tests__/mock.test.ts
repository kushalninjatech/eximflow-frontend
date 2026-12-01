import { beforeEach, describe, expect, it } from "vitest";
import { DAY } from "@/lib/api/core/mock";
import { bucketFor, dueLabel } from "../ageing";
import * as m from "../mock";
import { sumMoney } from "../../money";

beforeEach(() => m.resetPaymentsMock());

describe("ageing", () => {
  it("buckets by days overdue", () => {
    expect(bucketFor(-3)).toBe("not_due");
    expect(bucketFor(0)).toBe("not_due");
    expect(bucketFor(1)).toBe("overdue_1_30");
    expect(bucketFor(44)).toBe("overdue_31_60");
    expect(bucketFor(61)).toBe("overdue_60_plus");
  });

  it("labels due dates like the design", () => {
    const now = Date.now();
    expect(dueLabel(new Date(now - 26 * DAY).toISOString(), now)).toBe("26 days late");
    expect(dueLabel(new Date(now + 8 * DAY).toISOString(), now)).toBe("Due in 8 days");
    expect(dueLabel(new Date(now + 44 * DAY).toISOString(), now)).toBe("Not due");
  });
});

describe("payments mock", () => {
  it("summarises receivables in the reporting currency from converted figures", () => {
    const s = m.getSummary();
    expect(s.outstanding).toEqual({ amount: { amount: "1837577.5000", currency: "USD" }, invoices: 22, buyers: 9 });
    expect(s.overdue).toEqual({ amount: { amount: "186300.0000", currency: "USD" }, invoices: 3, oldest_days: 44 });
    expect(s.ageing.map((b) => [b.key, b.count, b.amount.amount])).toEqual([
      ["not_due", 19, "1651277.5000"],
      ["overdue_1_30", 2, "118000.0000"],
      ["overdue_31_60", 1, "68300.0000"],
      ["overdue_60_plus", 0, "0.0000"],
    ]);
    expect(s.incentives_due).toMatchObject({ amount: { amount: "420000.0000", currency: "INR" }, shipping_bills: 23 });
    expect(s.awaiting_certificate.count).toBe(3);
  });

  it("groups invoices with exact sums that add up to the total", () => {
    for (const group_by of ["ageing", "buyer", "terms"] as const) {
      const page = m.getInvoices({ bucket: "all", group_by, include_empty: false });
      expect(page.total).toBe(22);
      expect(page.groups.reduce((n, g) => n + g.count, 0)).toBe(22);
      expect(sumMoney(page.groups.map((g) => g.sum!), "USD").amount).toBe("1837577.5000");
    }
  });

  it("filters by bucket and hides empty groups unless asked", () => {
    const late = m.getInvoices({ bucket: "overdue_1_30", group_by: "ageing", include_empty: false });
    expect(late.groups.map((g) => g.key)).toEqual(["overdue_1_30"]);
    expect(late.groups[0].items.map((i) => i.number)).toEqual(["INV/26-27/0371", "INV/26-27/0391"]);
    const all = m.getInvoices({ bucket: "overdue_1_30", group_by: "ageing", include_empty: true });
    expect(all.groups).toHaveLength(4);
  });

  it("keeps the invoice currency and the converted figure side by side", () => {
    const page = m.getInvoices({ bucket: "all", group_by: "buyer", include_empty: false, buyer: "Scheldt Chemicals NV" });
    const inv = page.groups[0].items.find((i) => i.number === "INV/26-27/0388")!;
    expect(inv.amount).toEqual({ amount: "72000.0000", currency: "EUR" });
    expect(inv.reporting_amount).toEqual({ amount: "78120.0000", currency: "USD" });
  });

  it("approving a reminder resolves it with edits; snoozing sets a date", () => {
    const r = m.approveReminder("rem-0371", { body: "Dear Jonas, edited." });
    expect(r).toMatchObject({ status: "approved", edited: true, body: "Dear Jonas, edited." });
    expect(() => m.approveReminder("rem-0371")).toThrow(/already approved/);
    const z = m.snoozeReminder("rem-0391", 3);
    expect(z.status).toBe("snoozed");
    expect(Date.parse(z.snoozed_until!) - Date.now()).toBeGreaterThan(2.9 * DAY);
  });

  it("files a certificate only after its bank advice is matched", () => {
    const row = m.fileCertificate("rl-0365");
    expect(row).toMatchObject({ completed: 3, can_file: false, next: { text: "Filed just now · waiting on DGFT" } });
    expect(m.getSummary().awaiting_certificate.count).toBe(2);
    expect(() => m.fileCertificate("rl-0352")).toThrow(/can’t be filed yet/);
  });

  it("records a full payment: the invoice leaves the list, its reminder goes, the tracker starts", () => {
    const res = m.recordPayment({ invoice_id: "inv-0371", amount: { amount: "84600.00", currency: "USD" }, received_on: "2026-12-01", reference: "SWIFT 1" });
    expect(res.settled).toBe(true);
    expect(m.getSummary().outstanding.invoices).toBe(21);
    expect(m.getReminders().map((r) => r.id)).not.toContain("rem-0371");
    expect(m.getRealisation().items[0]).toMatchObject({ invoice_number: "INV/26-27/0371", completed: 1 });
  });

  it("records a partial payment in EUR and re-converts the remainder exactly", () => {
    m.recordPayment({ invoice_id: "inv-0388", amount: { amount: "12000", currency: "EUR" }, received_on: "2026-12-01", reference: "SWIFT 2" });
    const inv = m.getInvoices({ bucket: "all", group_by: "ageing", include_empty: false }).groups.flatMap((g) => g.items).find((i) => i.id === "inv-0388")!;
    expect(inv.amount.amount).toBe("60000.0000");
    expect(inv.reporting_amount).toEqual({ amount: "65100.0000", currency: "USD" });
  });

  it("rejects overpayments and wrong currencies", () => {
    expect(() => m.recordPayment({ invoice_id: "inv-0391", amount: { amount: "33400.01", currency: "USD" }, received_on: "", reference: "" })).toThrow(/more than/);
    expect(() => m.recordPayment({ invoice_id: "inv-0388", amount: { amount: "1", currency: "USD" }, received_on: "", reference: "" })).toThrow(/EUR/);
  });
});
