import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { sid } from "../directory";
import { DECLARATION_IDS } from "../fixtures";
import { customsKeys, useAddDeclarationEvent, useCreateDeclaration, useCustomsDeclaration, useCustomsJob, useDeclarationType, useSaveCustomsJob } from "../hooks";
import { issuesFromError, jobPutBody } from "../logic";
import { resetCustomsDb } from "../mock";
import { todayIso } from "../mock-support";
import type { CustomsJob, Declaration } from "../types";

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  resetCustomsDb();
  setApiMode("mock");
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => setApiMode(null));

describe("customs hooks", () => {
  it("loads one declaration type for PackForm", async () => {
    const { result } = renderHook(() => useDeclarationType("IN", "SHIPPING_BILL"), { wrapper });
    await waitFor(() => expect(result.current.data?.number_label).toBe("Shipping bill number"));
  });

  it("surfaces the pack's issues from a refused create", async () => {
    const { result } = renderHook(() => useCreateDeclaration(), { wrapper });
    act(() => result.current.mutate({ shipment_id: sid("sh", 8), type_code: "SHIPPING_BILL", number: "1234567", declaration_date: todayIso(), data: {} }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(issuesFromError(result.current.error).map((i) => i.field)).toEqual(["customs_office", "data.sb_type", "data.igst_status"]);
  });

  it("records LEO optimistically", async () => {
    const { result } = renderHook(() => ({ d: useCustomsDeclaration(DECLARATION_IDS.sb0409), add: useAddDeclarationEvent(DECLARATION_IDS.sb0409) }), { wrapper });
    await waitFor(() => expect(result.current.d.data).toBeDefined());
    act(() => result.current.add.mutate({ kind: "leo", date: todayIso(), effect: "cleared" }));
    await waitFor(() => expect(client.getQueryData<Declaration>(customsKeys.detail(DECLARATION_IDS.sb0409))!.status).toBe("cleared"));
    await waitFor(() => expect(result.current.add.isSuccess).toBe(true));
  });

  it("saves the broker job optimistically with exact totals", async () => {
    const { result } = renderHook(() => ({ j: useCustomsJob(sid("sh", 1)), save: useSaveCustomsJob(sid("sh", 1)) }), { wrapper });
    await waitFor(() => expect(result.current.j.data).toBeDefined());
    const job = result.current.j.data!;
    const body = jobPutBody(job);
    body.charges = [...(body.charges ?? []), { description: "Examination charges", currency: "INR", amount: "0.10", tax_amount: null }];
    act(() => result.current.save.mutate({ body, version: job.version }));
    await waitFor(() => expect(client.getQueryData<CustomsJob>(customsKeys.job(sid("sh", 1)))!.charge_totals).toEqual([{ currency: "INR", amount: "14200.10", tax_amount: "1451.00" }]));
    await waitFor(() => expect(result.current.save.isSuccess).toBe(true));
    expect(client.getQueryData<CustomsJob>(customsKeys.job(sid("sh", 1)))!.version).toBe(job.version + 1);
  });
});
