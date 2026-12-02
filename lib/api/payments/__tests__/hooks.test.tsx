import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { setCurrentDemo } from "@/lib/auth/demo";
import { keysForEvent } from "@/lib/api/stream/registry";
import { db, resetAllMoneyMocks } from "../mock";
import { moneyKeysFor, useAgeing, usePaymentsSummary } from "../index";
import { invoiceKeys, useCancelInvoice, useInvoice, useInvoiceList, useReminderList, useUpdateInvoice } from "@/lib/api/invoices";
import { receiptKeys, useAllocatePayment, usePaymentSuggestions, useReceipt } from "@/lib/api/receipts";
import { useRealisations, useRecordRealisationStage } from "@/lib/api/proceeds";
import { useIncentives, useUpdateIncentive } from "@/lib/api/incentives";
import type { InvoiceDetail } from "@/lib/api/invoices";

let qc: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  setApiMode("mock");
  resetAllMoneyMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
});
afterEach(() => {
  setApiMode(null);
  setCurrentDemo(null);
});

const byRef = (ref: string) => db().invoices.find((i) => i.ref === ref)!;

describe("money hooks (mock mode)", () => {
  it("loads the summary and ageing", async () => {
    const { result } = renderHook(() => ({ s: usePaymentsSummary(), a: useAgeing({ group_by: "buyer" }) }), { wrapper });
    await waitFor(() => expect(result.current.s.data && result.current.a.data).toBeTruthy());
    expect(result.current.s.data?.reminders_waiting).toBe(1);
    expect(result.current.a.data?.groups.length).toBeGreaterThan(3);
  });

  it("pages the invoice list by cursor", async () => {
    const { result } = renderHook(() => useInvoiceList({ limit: 4 }), { wrapper });
    await waitFor(() => expect(result.current.items).toHaveLength(4));
    expect(result.current.hasMore).toBe(true);
    await act(async () => {
      await result.current.loadMore();
    });
    await waitFor(() => expect(result.current.items).toHaveLength(8));
  });

  it("patches a draft optimistically and rolls back when the server refuses (412)", async () => {
    const draft = db().invoices.find((i) => i.status === "draft")!;
    const { result } = renderHook(() => ({ inv: useInvoice(draft.id), update: useUpdateInvoice() }), { wrapper });
    await waitFor(() => expect(result.current.inv.data).toBeTruthy());
    const original = result.current.inv.data!.buyer_reference;
    act(() => result.current.update.mutate({ id: draft.id, version: draft.version + 9, body: { buyer_reference: "PO-NEW" } }));
    await waitFor(() => expect(result.current.update.isError).toBe(true));
    expect(qc.getQueryData<InvoiceDetail>(invoiceKeys.detail(draft.id))?.buyer_reference).toBe(original);
    act(() => result.current.update.mutate({ id: draft.id, version: draft.version, body: { buyer_reference: "PO-NEW" } }));
    await waitFor(() => expect(result.current.update.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.inv.data?.buyer_reference).toBe("PO-NEW"));
  });

  it("shows a cancel at once and restores it when refused (409)", async () => {
    const paid = byRef("INV-2026-0141");
    const { result } = renderHook(() => ({ inv: useInvoice(paid.id), cancel: useCancelInvoice() }), { wrapper });
    await waitFor(() => expect(result.current.inv.data).toBeTruthy());
    act(() => result.current.cancel.mutate({ id: paid.id, version: paid.version, reason: "Wrong" }));
    await waitFor(() => expect(result.current.cancel.isError).toBe(true));
    expect(result.current.cancel.error?.message).toBe("Undo the payments matched to this invoice before cancelling it.");
    expect(qc.getQueryData<InvoiceDetail>(invoiceKeys.detail(paid.id))?.status).toBe("paid");
  });

  it("allocates from a suggestion and refreshes invoices", async () => {
    const pay = db().payments.find((p) => p.amount === "18900.00")!;
    const { result } = renderHook(() => ({ pay: useReceipt(pay.id), sugg: usePaymentSuggestions(pay.id), alloc: useAllocatePayment() }), { wrapper });
    await waitFor(() => expect(result.current.sugg.data && result.current.pay.data).toBeTruthy());
    const best = result.current.sugg.data!.suggestions[0];
    expect(best.kind).toBe("exact");
    act(() => result.current.alloc.mutate({ id: pay.id, version: pay.version, body: { lines: best.lines.map((l) => ({ invoice_id: l.invoice_id, amount: l.amount, bank_charges: l.bank_charges })) } }));
    await waitFor(() => expect(result.current.alloc.isSuccess).toBe(true));
    expect(qc.getQueryData<{ status: string }>(receiptKeys.detail(pay.id))?.status).toBe("allocated");
    expect(byRef("INV-2026-0144").status).toBe("paid");
  });

  it("moves a realisation stage optimistically", async () => {
    const r = db().realisations.find((x) => x.invoice_ref === "INV-2026-0146")!;
    const { result } = renderHook(() => ({ list: useRealisations(), record: useRecordRealisationStage() }), { wrapper });
    await waitFor(() => expect(result.current.list.items.length).toBeGreaterThan(0));
    act(() => result.current.record.mutate({ id: r.id, body: { stage: "bank_advice", reference: "IRM0026133104" } }));
    await waitFor(() => expect(result.current.record.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.list.items.find((x) => x.id === r.id)?.current_stage).toBe("bank_advice"));
  });

  it("keeps a refused claim status off the screen", async () => {
    const blocked = db().incentives.find((c) => c.programme_code === "IGST_REFUND")!;
    const { result } = renderHook(() => ({ list: useIncentives(), update: useUpdateIncentive() }), { wrapper });
    await waitFor(() => expect(result.current.list.items.length).toBeGreaterThan(0));
    act(() => result.current.update.mutate({ id: blocked.id, version: blocked.version, body: { status: "claimed" } }));
    await waitFor(() => expect(result.current.update.isError).toBe(true));
    expect(result.current.list.items.find((c) => c.id === blocked.id)?.status).toBe("blocked");
  });

  it("lists reminders with amounts hidden for trade roles", async () => {
    setCurrentDemo("demo_sales");
    const { result } = renderHook(() => useReminderList(), { wrapper });
    await waitFor(() => expect(result.current.items.length).toBeGreaterThan(0));
    expect(result.current.items[0].invoice.outstanding_amount).toBeNull();
  });
});

describe("live updates", () => {
  it("refresh the money data each event touches", () => {
    expect(moneyKeysFor("payment.allocated")).toEqual(expect.arrayContaining([["payments"], ["invoices"], ["realisations"]]));
    expect(moneyKeysFor("payment.reminder_drafted")).toEqual(expect.arrayContaining([["reminders"], ["approvals"]]));
    expect(moneyKeysFor("incentive.blocked")).toEqual(expect.arrayContaining([["incentives"], ["payments"]]));
    expect(moneyKeysFor("shipment.updated")).toEqual([]);
    const keys = keysForEvent({ id: "1", type: "remittance.allocated", subject_type: "inward_remittance", subject_id: "x", payload: {} });
    expect(keys).toEqual(expect.arrayContaining([["irms"], ["realisations"], ["remittances"]]));
  });
});
