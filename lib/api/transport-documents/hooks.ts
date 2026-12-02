"use client";

/** Transport document hooks (SHP-14). Status steps apply optimistically and roll back on a 409. */
import { useQuery } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import type { WriteOpts } from "@/lib/api/shipment-ops/adapter";
import { patchById, useOpsMutation } from "@/lib/api/shipment-ops/hooks";
import { transportDocumentsApi } from "./adapter";
import { nextStatus, updateResetsApproval } from "./logic";
import type { TransportDocument, TransportDocumentCreateInput as TransportDocumentCreate, TransportDocumentIssue, TransportDocumentRelease, TransportDocumentUpdate } from "./types";

export const transportDocumentsKey = (shipmentId: string) => opKey("list_transport_documents", { path: { shipment_id: shipmentId } });
export const transportDocumentKey = (shipmentId: string, id: string) => opKey("get_transport_document", { path: { shipment_id: shipmentId, transport_document_id: id } });

export function useTransportDocuments(shipmentId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: transportDocumentsKey(shipmentId),
    queryFn: ({ signal }) => transportDocumentsApi.list(shipmentId, signal),
    enabled: options.enabled ?? !!shipmentId,
  });
}

export function useTransportDocument(shipmentId: string, id: string | null | undefined) {
  return useQuery({
    queryKey: transportDocumentKey(shipmentId, id ?? ""),
    queryFn: ({ signal }) => transportDocumentsApi.get(shipmentId, id!, signal),
    enabled: !!shipmentId && !!id,
  });
}

type W<T> = T & { opts?: WriteOpts };
const listKey = (shipmentId: string) => () => transportDocumentsKey(shipmentId);
const step = (old: unknown, id: string, patch: Partial<TransportDocument> = {}) =>
  patchById<TransportDocument>(old, id, (t) => ({ ...t, status: nextStatus(t.status) ?? t.status, ...patch }));

export function useCreateTransportDocument(shipmentId: string) {
  return useOpsMutation<W<{ body: TransportDocumentCreate }>, TransportDocument>({
    shipmentId,
    create: true,
    mutationFn: ({ body, opts }, { idempotencyKey }) => transportDocumentsApi.create(shipmentId, body, { ...opts, idempotencyKey }),
  });
}

export function useUpdateTransportDocument(shipmentId: string) {
  return useOpsMutation<W<{ id: string; body: TransportDocumentUpdate }>, TransportDocument>({
    shipmentId,
    mutationFn: ({ id, body, opts }) => transportDocumentsApi.update(shipmentId, id, body, opts),
    optimistic: {
      key: listKey(shipmentId),
      apply: (old, { id, body }) =>
        patchById<TransportDocument>(old, id, (t) => {
          const next = { ...t, ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) } as TransportDocument;
          return updateResetsApproval(t, body) ? { ...next, status: "draft", draft_approved_at: null, draft_approved_by: null } : next;
        }),
    },
  });
}

export function useApproveTransportDraft(shipmentId: string) {
  return useOpsMutation<W<{ id: string }>, TransportDocument>({
    shipmentId,
    mutationFn: ({ id, opts }) => transportDocumentsApi.approveDraft(shipmentId, id, opts),
    optimistic: { key: listKey(shipmentId), apply: (old, { id }) => step(old, id, { draft_approved_at: new Date().toISOString() }) },
  });
}

export function useIssueTransportDocument(shipmentId: string) {
  return useOpsMutation<W<{ id: string; body: TransportDocumentIssue }>, TransportDocument>({
    shipmentId,
    mutationFn: ({ id, body, opts }) => transportDocumentsApi.issue(shipmentId, id, body, opts),
    optimistic: { key: listKey(shipmentId), apply: (old, { id, body }) => step(old, id, { issue_date: body.issue_date, ...(body.number ? { number: body.number } : {}) }) },
  });
}

export function useReleaseTransportDocument(shipmentId: string) {
  return useOpsMutation<W<{ id: string; body: TransportDocumentRelease }>, TransportDocument>({
    shipmentId,
    mutationFn: ({ id, body, opts }) => transportDocumentsApi.release(shipmentId, id, body, opts),
    optimistic: { key: listKey(shipmentId), apply: (old, { id, body }) => step(old, id, { release_method: body.method, release_reference: body.reference ?? null }) },
  });
}
