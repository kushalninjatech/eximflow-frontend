/**
 * The pre-contract Documents layer the current Documents screens (DOC-01 board, DOC-13 review) still use. Stage 2
 * replaces those screens with ones on `@/lib/api/documents` (typed on openapi.json); then this folder goes.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { approvalsKeys } from "@/lib/api/approvals";
import { ApiError, apiBaseUrl, mockResponse, pickAdapter, request, type Page } from "@/lib/api/core";
import {
  DEFAULT_DOCUMENTS_PREFERENCE,
  decideFindingMock,
  getDocumentMock,
  getDocumentsPreferenceMock,
  listDocumentsMock,
  saveDocumentsPreferenceMock,
  sendCorrectionMock,
  setReviewMock,
} from "./mock-state";
import type {
  DocumentDetail,
  DocumentListFilter,
  DocumentSummary,
  DocumentsViewPreference,
  FindingDecision,
  ManualReviewStatus,
  SendCorrectionResult,
} from "./types";

export type * from "./types";
export { DECISION_LABEL, SEVERITY } from "./types";
export { DEFAULT_DOCUMENTS_PREFERENCE };
export { matchesDocument, needsDecisions, reviewMoveRefusal } from "./rules";

export interface DocumentsApi {
  /** `GET /documents?status=` — additive endpoint for the Documents index. */
  list(filter: DocumentListFilter): Promise<Page<DocumentSummary>>;
  get(id: string): Promise<DocumentDetail>;
  /** `PATCH /documents/{id}/findings/{finding}` — additive: the person's decision on one finding. */
  decide(id: string, findingId: string, decision: FindingDecision | null): Promise<DocumentDetail>;
  /** `POST /documents/{id}/correction-request` — additive: turns decisions into an approval. */
  sendCorrection(id: string): Promise<SendCorrectionResult>;
  /** Board move: mark a fully decided document checked, or reopen a checked one. Never sends anything. */
  setReview(id: string, review: ManualReviewStatus): Promise<DocumentSummary>;
  viewPreference(): Promise<DocumentsViewPreference>;
  saveViewPreference(p: DocumentsViewPreference): Promise<DocumentsViewPreference>;
}

const http: DocumentsApi = {
  list: (filter) => request("/documents", { query: { status: filter === "all" ? undefined : filter, limit: 50 } }),
  get: (id) => request(`/documents/${encodeURIComponent(id)}`),
  decide: (id, findingId, decision) =>
    request(`/documents/${encodeURIComponent(id)}/findings/${encodeURIComponent(findingId)}`, { method: "PATCH", body: { decision } }),
  sendCorrection: (id) => request(`/documents/${encodeURIComponent(id)}/correction-request`, { method: "POST" }),
  // TODO(verify): not in backend brief §5
  setReview: (id, review) => request(`/documents/${encodeURIComponent(id)}`, { method: "PATCH", body: { review } }),
  viewPreference: () => request("/me/view-preferences/documents"),
  saveViewPreference: (p) => request("/me/view-preferences/documents", { method: "PUT", body: p }),
};

async function run<T>(fn: () => T): Promise<T> {
  await mockResponse(null);
  return structuredClone(fn());
}

const mock: DocumentsApi = {
  list: (filter) => run(() => ({ items: listDocumentsMock(filter), next_cursor: null })),
  get: (id) => run(() => getDocumentMock(id)),
  decide: (id, findingId, decision) => run(() => decideFindingMock(id, findingId, decision)),
  sendCorrection: (id) => run(() => sendCorrectionMock(id)),
  setReview: (id, review) => run(() => setReviewMock(id, review)),
  viewPreference: () => mockResponse(getDocumentsPreferenceMock(), 0),
  saveViewPreference: (p) => run(() => saveDocumentsPreferenceMock(p)),
};

export const documentsApi = pickAdapter({ mock, http });

/** `GET /documents/{id}/pages/{n}.png` — the rendered page when no text layer is served. */
export function pageImageUrl(id: string, n: number): string {
  return `${apiBaseUrl.replace(/\/$/, "")}/documents/${encodeURIComponent(id)}/pages/${n}.png`;
}

export const documentsKeys = {
  all: ["documents"] as const,
  list: (filter: DocumentListFilter) => [...documentsKeys.all, "list", filter] as const,
  detail: (id: string) => [...documentsKeys.all, "detail", id] as const,
  preference: () => [...documentsKeys.all, "view-preference"] as const,
};

const noRetryOn404 = (count: number, err: unknown) => !(err instanceof ApiError && err.status === 404) && count < 1;

export function useDocuments(filter: DocumentListFilter) {
  return useQuery({ queryKey: documentsKeys.list(filter), queryFn: () => documentsApi.list(filter), placeholderData: (prev) => prev });
}

export function useDocument(id: string) {
  return useQuery({ queryKey: documentsKeys.detail(id), queryFn: () => documentsApi.get(id), retry: noRetryOn404 });
}

/** Optimistic: J/K/A run faster than a round trip, so the card updates at once and rolls back on error. */
export function useDecideFinding(id: string) {
  const qc = useQueryClient();
  const key = documentsKeys.detail(id);
  const mutationKey = [...documentsKeys.all, "decide", id];
  return useMutation({
    mutationKey,
    mutationFn: ({ findingId, decision }: { findingId: string; decision: FindingDecision | null }) => documentsApi.decide(id, findingId, decision),
    onMutate: async ({ findingId, decision }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<DocumentDetail>(key);
      if (prev) {
        qc.setQueryData<DocumentDetail>(key, {
          ...prev,
          findings: prev.findings.map((f) => (f.id === findingId ? { ...f, decision } : f)),
        });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
    // Only take the server copy when no other decision is in flight, so quick J/A/J/A never flickers back.
    onSuccess: (doc) => {
      if (qc.isMutating({ mutationKey }) <= 1) qc.setQueryData(key, doc);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [...documentsKeys.all, "list"] }),
  });
}

export function useSendCorrection(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => documentsApi.sendCorrection(id),
    onSuccess: (res) => {
      qc.setQueryData(documentsKeys.detail(id), res.document);
      void qc.invalidateQueries({ queryKey: [...documentsKeys.all, "list"] });
      return qc.invalidateQueries({ queryKey: approvalsKeys.all });
    },
  });
}

/**
 * Board move between review statuses. Optimistic: every cached list shows the new status at once,
 * and goes back if the server refuses (the board then shows the reason).
 */
export function useMoveDocument() {
  const qc = useQueryClient();
  const listKey = [...documentsKeys.all, "list"];
  return useMutation({
    mutationFn: ({ id, review }: { id: string; review: ManualReviewStatus }) => documentsApi.setReview(id, review),
    onMutate: async ({ id, review }) => {
      await qc.cancelQueries({ queryKey: listKey });
      const prev = qc.getQueriesData<Page<DocumentSummary>>({ queryKey: listKey });
      qc.setQueriesData<Page<DocumentSummary>>({ queryKey: listKey }, (page) =>
        page ? { ...page, items: page.items.map((d) => (d.id === id ? { ...d, review } : d)) } : page,
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: (_d, _e, { id }) => {
      void qc.invalidateQueries({ queryKey: documentsKeys.detail(id) });
      return qc.invalidateQueries({ queryKey: listKey });
    },
  });
}

export function useViewPreference() {
  return useQuery({ queryKey: documentsKeys.preference(), queryFn: documentsApi.viewPreference, staleTime: Infinity });
}

export function useSaveViewPreference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: DocumentsViewPreference) => documentsApi.saveViewPreference(p),
    onMutate: (p) => qc.setQueryData(documentsKeys.preference(), p),
  });
}
