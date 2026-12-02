"use client";

/** TanStack Query hooks for sales orders and proforma invoices. Keys from `opKey`; `["orders"]` refreshes all sales. */
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { callOp, defineMockOp, hasMockOp, opKey, type OpResult } from "@/lib/api/core/ops";
import { mockResponse } from "@/lib/api/core/mock";
import { useCursorList } from "@/lib/api/core/pagination";
import { useIdempotencyKey } from "@/lib/api/core/mutations";
import { requestAiDraft } from "@/lib/api/sales/ai-drafts";
import { invalidateSales, moveInBoard, patchEverywhere, rollback, snapshot, SALES_DOMAIN } from "@/lib/api/sales/query";
import type {
  LineCancelRequest,
  ProformaIssue,
  PurchaseOrderSplitRequest,
  SalesOrder,
  SalesOrderAmend,
  SalesOrderCreate,
  SalesOrderPage,
  SalesOrderRow,
  SalesOrderTransition,
  SalesOrderUpdate,
  ShipmentFromOrder,
  TransportMode,
} from "@/lib/api/sales/types";
import type { SalesOrderBoardQuery, SalesOrderListQuery, ShipmentPick } from "./api";
import { salesOrdersApi } from "./mock";

const p = (id: string) => ({ path: { sales_order_id: id } });

export const salesOrderKeys = {
  list: (q: SalesOrderListQuery) => [...opKey("list_sales_orders", { query: q }), "infinite"] as const,
  board: (q: SalesOrderBoardQuery) => opKey("list_sales_orders", { query: q }),
  detail: (id: string) => opKey("get_sales_order", p(id)),
  versions: (id: string) => opKey("list_sales_order_versions", p(id)),
  fulfilment: (id: string) => opKey("get_sales_order_fulfilment", p(id)),
  documents: (id: string, mode?: TransportMode) => opKey("get_sales_order_requirements", { ...p(id), query: { mode } }),
  credit: (partyId: string) => ["parties", "exposure", partyId] as const,
  // Invoices and LCs live in other domains: the key sits under "orders" so invalidateSales() refreshes it too.
  payments: (id: string) => ["orders", "sales-order-payments", id] as const,
};

export function useSalesOrders(query: SalesOrderListQuery = {}, opts: { enabled?: boolean } = {}) {
  return useCursorList<SalesOrderRow, SalesOrderPage>({ queryKey: salesOrderKeys.list(query), fetchPage: (cursor) => salesOrdersApi.list({ ...query, cursor }), enabled: opts.enabled });
}

export function useSalesOrderBoard(query: SalesOrderBoardQuery, opts: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: salesOrderKeys.board(query), queryFn: () => salesOrdersApi.board(query), placeholderData: keepPreviousData, enabled: opts.enabled });
}

export function useSalesOrder(id: string | null | undefined) {
  return useQuery({ queryKey: salesOrderKeys.detail(id ?? ""), queryFn: () => salesOrdersApi.get(id as string), enabled: !!id });
}

export function useSalesOrderVersions(id: string | null | undefined) {
  return useQuery({ queryKey: salesOrderKeys.versions(id ?? ""), queryFn: () => salesOrdersApi.versions(id as string), enabled: !!id });
}

export function useFulfilment(id: string | null | undefined) {
  return useQuery({ queryKey: salesOrderKeys.fulfilment(id ?? ""), queryFn: () => salesOrdersApi.fulfilment(id as string), enabled: !!id });
}

/** SO-01 "shipped vs balance" for the visible rows: one fulfilment read per order (cached per order). */
export function useFulfilments(ids: readonly string[]) {
  return useQueries({ queries: ids.map((id) => ({ queryKey: salesOrderKeys.fulfilment(id), queryFn: () => salesOrdersApi.fulfilment(id), staleTime: 60_000 })) });
}

/** SO-02f the order's invoices and letters of credit. */
export function useOrderPayments(id: string | null | undefined) {
  return useQuery({ queryKey: salesOrderKeys.payments(id ?? ""), queryFn: () => salesOrdersApi.payments(id as string), enabled: !!id });
}

export function useRequiredDocuments(id: string | null | undefined, mode?: TransportMode) {
  return useQuery({ queryKey: salesOrderKeys.documents(id ?? "", mode), queryFn: () => salesOrdersApi.requiredDocuments(id as string, mode), enabled: !!id });
}

/** SO-08 the buyer's exposure vs credit limit (MOCK endpoint until the backend ships it). */
export function useCreditExposure(partyId: string | null | undefined) {
  return useQuery({ queryKey: salesOrderKeys.credit(partyId ?? ""), queryFn: () => salesOrdersApi.creditExposure(partyId as string), enabled: !!partyId, staleTime: 60_000 });
}

export function useCreateSalesOrder() {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: SalesOrderCreate) => salesOrdersApi.create(body, { idempotencyKey: idem.key() }),
    onSuccess: (so) => {
      idem.reset();
      qc.setQueryData(salesOrderKeys.detail(so.id), so);
      return invalidateSales(qc);
    },
  });
}

/** PATCH with If-Match; header fields show at once and roll back on refusal. Also SO-03 attach PO. */
export function useUpdateSalesOrder(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, version }: { body: SalesOrderUpdate; version: number }) => salesOrdersApi.update(id, body, version),
    onMutate: async ({ body }) => {
      const snap = await snapshot(qc, SALES_DOMAIN);
      const header = Object.fromEntries(Object.entries(body).filter(([k, v]) => k !== "lines" && v !== undefined)) as Partial<SalesOrder>;
      patchEverywhere<SalesOrder>(qc, SALES_DOMAIN, id, (so) => ({ ...so, ...header }));
      return { snap };
    },
    onError: (_e, _v, ctx) => rollback(qc, ctx?.snap),
    onSuccess: (so) => qc.setQueryData(salesOrderKeys.detail(id), so),
    onSettled: () => invalidateSales(qc),
  });
}

/** Confirm / cancel / mark shipped / close; the board card moves at once. */
export function useTransitionSalesOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body, version }: { id: string; body: SalesOrderTransition; version?: number }) => salesOrdersApi.transition(id, body, version),
    onMutate: async ({ id, body }) => {
      const snap = await snapshot(qc, SALES_DOMAIN);
      for (const [key, data] of snap) {
        if (data && typeof data === "object" && "groups" in (data as object)) qc.setQueryData(key, moveInBoard(data as Parameters<typeof moveInBoard>[0], id, body.to));
      }
      patchEverywhere<SalesOrderRow>(qc, SALES_DOMAIN, id, (r) => ({ ...r, status: body.to }));
      return { snap };
    },
    onError: (_e, _v, ctx) => rollback(qc, ctx?.snap),
    onSuccess: (so) => qc.setQueryData(salesOrderKeys.detail(so.id), so),
    onSettled: () => invalidateSales(qc),
  });
}

/** SO-04 amend with a reason (If-Match). */
export function useAmendSalesOrder(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, version }: { body: SalesOrderAmend; version: number }) => salesOrdersApi.amend(id, body, version),
    onSuccess: (so) => qc.setQueryData(salesOrderKeys.detail(id), so),
    onSettled: () => invalidateSales(qc, [["documents"], ["generated-documents"]]),
  });
}

/** SO-05 cancel part of a line or short-close it. */
export function useCancelSalesOrderLine(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ lineId, body, version }: { lineId: string; body: LineCancelRequest; version?: number }) => salesOrdersApi.cancelLine(id, lineId, body, version),
    onSuccess: (so) => qc.setQueryData(salesOrderKeys.detail(id), so),
    onSettled: () => invalidateSales(qc),
  });
}

/** PI-01 issue the proforma (number + PI document). */
export function useIssueProforma(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, version }: { body: ProformaIssue | null; version?: number }) => salesOrdersApi.issueProforma(id, body, version),
    onSuccess: (so) => qc.setQueryData(salesOrderKeys.detail(id), so),
    onSettled: () => invalidateSales(qc, [["documents"], ["generated-documents"]]),
  });
}

/** SO-07 split into supplier POs. */
export function useCreatePurchaseOrders(id: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: PurchaseOrderSplitRequest | null) => salesOrdersApi.createPurchaseOrders(id, body, { idempotencyKey: idem.key() }),
    onSuccess: () => idem.reset(),
    onSettled: () => invalidateSales(qc, [["purchase-orders"]]),
  });
}

/** SO-06 create a shipment (all lines, or the picked lines and quantities). */
export function useCreateShipmentFromOrder(id: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: ({ body, picks }: { body: ShipmentFromOrder; picks?: ShipmentPick[] }) => salesOrdersApi.createShipment(id, body, picks, { idempotencyKey: idem.key() }),
    onSuccess: () => idem.reset(),
    onSettled: () => invalidateSales(qc, [["shipments"]]),
  });
}

export function useArchiveSalesOrder() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ id, version }: { id: string; version: number }) => salesOrdersApi.archive(id, version), onSettled: () => invalidateSales(qc) });
}

export function useRestoreSalesOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => salesOrdersApi.restore(id),
    onSuccess: (so) => qc.setQueryData(salesOrderKeys.detail(so.id), so),
    onSettled: () => invalidateSales(qc),
  });
}

/** "Draft with AI" on the proforma editor: ghost values to review; nothing is saved. */
export function useDraftProformaWithAi() {
  return useMutation({ mutationFn: (salesOrderId: string) => requestAiDraft({ kind: "proforma", subject: { type: "sales_order", id: salesOrderId } }) });
}

/**
 * PI-02 "Send proforma": `POST /messages` with the PI document attached (subject: the sales order). The person's
 * send is the approval; the outbox holds it for the undo window. Mock: answers like the outbox when the messages
 * domain hasn't registered `send_message`.
 */
if (!hasMockOp("send_message"))
  defineMockOp("send_message", ({ body }) => {
    const now = Date.now();
    return mockResponse({
      id: crypto.randomUUID(),
      approval_id: crypto.randomUUID(),
      outbox_item_id: crypto.randomUUID(),
      status: "scheduled",
      status_label: "Sending",
      channel: body!.channel,
      party_id: body!.party_id,
      party_name: null,
      contacts: body!.contact_ids.map((id) => ({ id, name: null })),
      subject_type: body!.subject_type,
      subject_id: body!.subject_id,
      subject: body!.subject ?? null,
      body: body!.body ?? "",
      attachments: (body!.document_ids ?? []).map((document_id) => ({ document_id, document_type_code: "PI", filename: "proforma.pdf" })),
      template_id: null,
      whatsapp_template_name: null,
      thread_id: null,
      send_at: body!.send_at ?? null,
      sent_at: null,
      sent_by: null,
      undo_until: new Date(now + 60_000).toISOString(),
      error: null,
      created_at: new Date(now).toISOString(),
    } as unknown as OpResult<"send_message">);
  });

export function useSendProforma() {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: ({ so, channel, contactIds, subject, body }: { so: SalesOrder; channel: "email" | "whatsapp"; contactIds: string[]; subject: string | null; body: string }) =>
      callOp("send_message", {
        body: { channel, contact_ids: contactIds, party_id: so.customer_id, subject_type: "sales_order", subject_id: so.id, subject, body, document_ids: so.proforma_document ? [so.proforma_document.document_id] : [], confirm_first_contact: false },
        idempotencyKey: idem.key(),
      }),
    onSuccess: () => idem.reset(),
    onSettled: () => invalidateSales(qc, [["interactions"], ["messages"], ["outbox"]]),
  });
}
