import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, dayKey } from "@/lib/dates";
import { collectionInputProblem, collectionMoveRefusal, promisedDateProblem } from "../collection";
import { patchInvoicesPage, paymentsApi, paymentsKeys, useSetCollectionStatus, type InvoiceQuery, type InvoicesPage } from "../index";
import * as m from "../mock";

beforeEach(() => {
  m.resetPaymentsMock();
  vi.restoreAllMocks();
});

const byStatus: InvoiceQuery = { bucket: "all", group_by: "status", include_empty: true };
const invoice = (id: string) => m.getInvoices(byStatus).groups.flatMap((g) => g.items).find((r) => r.id === id)!;
const today = dayKey(Date.now());

describe("collection move guard", () => {
  it("refuses a hand move into Reminded: reminders only go out through Approvals", () => {
    expect(collectionMoveRefusal({ collection_status: "open" }, "reminded")).toMatch(/sent from Approvals/);
    expect(collectionMoveRefusal({ collection_status: "reminded" }, "reminded")).toBeNull();
  });

  it("allows the other moves, including out of Reminded", () => {
    for (const to of ["open", "promised", "disputed", "on_hold"] as const) expect(collectionMoveRefusal({ collection_status: "reminded" }, to)).toBeNull();
  });

  it("needs a promised date that isn't in the past", () => {
    expect(promisedDateProblem(undefined, today)).toBe("Add the date they promised to pay.");
    expect(promisedDateProblem("next week", today)).toBe("Add the date they promised to pay.");
    expect(promisedDateProblem(addDays(today, -1), today)).toBe("The promised date can’t be in the past.");
    expect(promisedDateProblem(today, today)).toBeNull();
    expect(collectionInputProblem({ collection_status: "open" }, { status: "promised" }, today)).toMatch(/Add the date/);
    expect(collectionInputProblem({ collection_status: "open" }, { status: "disputed" }, today)).toBeNull();
  });
});

describe("payments mock: collection status", () => {
  it("seeds statuses and groups by them", () => {
    const page = m.getInvoices(byStatus);
    expect(page.groups.map((g) => [g.key, g.count])).toEqual([
      ["open", 17],
      ["reminded", 2],
      ["promised", 1],
      ["disputed", 1],
      ["on_hold", 1],
    ]);
    expect(invoice("inv-0391").promised_on).toBe(addDays(today, 2));
    expect(invoice("inv-0371").realise_by > today).toBe(true);
  });

  it("refuses Reminded with a 409 and a bad promise with a 422, changing nothing", () => {
    expect(() => m.setCollectionStatus("inv-0371", { status: "reminded" })).toThrow(expect.objectContaining({ status: 409, message: expect.stringMatching(/Approvals/) }));
    expect(() => m.setCollectionStatus("inv-0371", { status: "promised" })).toThrow(expect.objectContaining({ status: 422 }));
    expect(() => m.setCollectionStatus("inv-0371", { status: "promised", promised_on: addDays(today, -3) })).toThrow(expect.objectContaining({ status: 422 }));
    expect(invoice("inv-0371").collection_status).toBe("open");
  });

  it("records a promise with its date, and clears the date when the invoice moves on", () => {
    const promised = m.setCollectionStatus("inv-0371", { status: "promised", promised_on: addDays(today, 4) });
    expect(promised).toMatchObject({ collection_status: "promised", promised_on: addDays(today, 4) });
    expect(m.setCollectionStatus("inv-0371", { status: "disputed" })).toMatchObject({ collection_status: "disputed", promised_on: undefined });
  });

  it("an approved reminder is what moves an invoice to Reminded", () => {
    const rem = m.getReminders().find((r) => r.invoice_id === "inv-0371")!;
    m.approveReminder(rem.id);
    expect(invoice("inv-0371")).toMatchObject({ collection_status: "reminded" });
    expect(invoice("inv-0371").last_reminded_at).toBeTruthy();
  });
});

describe("patchInvoicesPage", () => {
  it("moves the invoice between status groups and patches it in other groupings", () => {
    const page = m.getInvoices(byStatus);
    const next = patchInvoicesPage(page, byStatus, "inv-0371", { collection_status: "disputed" });
    expect(next.groups.find((g) => g.key === "open")!.items.some((r) => r.id === "inv-0371")).toBe(false);
    expect(next.groups.find((g) => g.key === "disputed")!.items[0]).toMatchObject({ id: "inv-0371", collection_status: "disputed" });
    expect(next.groups.find((g) => g.key === "disputed")!.count).toBe(2);

    const q: InvoiceQuery = { bucket: "all", group_by: "buyer", include_empty: false };
    const byBuyer = patchInvoicesPage(m.getInvoices(q), q, "inv-0371", { collection_status: "disputed" });
    expect(byBuyer.groups.flatMap((g) => g.items).find((r) => r.id === "inv-0371")!.collection_status).toBe("disputed");
    expect(byBuyer.total).toBe(22);
  });
});

describe("useSetCollectionStatus", () => {
  function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(paymentsKeys.invoices(byStatus), m.getInvoices(byStatus));
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useSetCollectionStatus(), { wrapper });
    const groupOf = (id: string) => client.getQueryData<InvoicesPage>(paymentsKeys.invoices(byStatus))!.groups.find((g) => g.items.some((r) => r.id === id))?.key;
    return { result, groupOf };
  }

  it("moves the invoice in the cache before the server answers", async () => {
    let release!: () => void;
    const real = paymentsApi.setCollectionStatus;
    vi.spyOn(paymentsApi, "setCollectionStatus").mockImplementation((id, input) => new Promise((res) => (release = () => res(real(id, input)))));
    const { result, groupOf } = setup();
    let done!: Promise<unknown>;
    act(() => {
      done = result.current.mutateAsync({ id: "inv-0371", input: { status: "on_hold" } });
    });
    await waitFor(() => expect(groupOf("inv-0371")).toBe("on_hold"));
    await act(async () => {
      release();
      await done;
    });
    expect(invoice("inv-0371").collection_status).toBe("on_hold");
  });

  it("puts the invoice back when the server refuses", async () => {
    vi.spyOn(paymentsApi, "setCollectionStatus").mockImplementation((id, input) => Promise.resolve().then(() => m.setCollectionStatus(id, input)));
    const { result, groupOf } = setup();
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "inv-0371", input: { status: "promised", promised_on: addDays(today, -1) } })).rejects.toMatchObject({ status: 422 });
    });
    expect(groupOf("inv-0371")).toBe("open");
  });
});
