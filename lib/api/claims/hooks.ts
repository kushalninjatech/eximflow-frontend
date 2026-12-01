"use client";

/**
 * TanStack Query hooks for claims (CLM-01, CLM-02). Writes to the claim send the `version` the person loaded
 * (If-Match; 412 when someone saved since). Edits and moves apply optimistically and roll back on error; creates
 * and recoveries keep one Idempotency-Key per logical create.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { etagFor } from "@/lib/api/core/etag";
import { useIdempotencyKey } from "@/lib/api/core/mutations";
import { DEFAULT_PAGE_SIZE, useCursorList } from "@/lib/api/core/pagination";
import { defined, invalidate, patchLists, rollback, snapshot } from "@/lib/api/risk/cache";
import { claimsApi } from "./adapter";
import { claimsKeys } from "./keys";
import type { Claim, ClaimCreate, ClaimDetail, ClaimFilters, ClaimGroupBy, ClaimTransition, ClaimUpdate, EvidenceInput, Page, RecoveryInput, SettlementDecision, SettlementInput } from "./types";

/** CLM-01: the register (`items`, `loadMore()`, `hasMore`). */
export function useClaims(filters: ClaimFilters = {}, options: { limit?: number; enabled?: boolean } = {}) {
  const limit = options.limit ?? DEFAULT_PAGE_SIZE;
  return useCursorList<Claim, Page<Claim>>({
    queryKey: claimsKeys.list(filters, limit),
    fetchPage: (cursor, signal) => claimsApi.list(filters, { cursor, limit, signal }),
    enabled: options.enabled,
  });
}

/** CLM-01 board layout (group by status, kind or direction). */
export function useClaimBoard(groupBy: ClaimGroupBy, filters: ClaimFilters & { show_empty?: boolean } = {}, enabled = true) {
  return useQuery({ queryKey: claimsKeys.board(groupBy, filters), queryFn: ({ signal }) => claimsApi.board(groupBy, filters, { signal }), enabled });
}

/** CLM-02: the record. */
export function useClaim(id: string | null | undefined) {
  return useQuery({ queryKey: claimsKeys.detail(id ?? ""), queryFn: ({ signal }) => claimsApi.get(id as string, { signal }), enabled: !!id });
}

export function useCreateClaim() {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: ClaimCreate) => claimsApi.create(body, { idempotencyKey: idem.key() }),
    onSuccess: (c) => {
      idem.reset();
      qc.setQueryData(claimsKeys.detail(c.id), c);
      return invalidate(qc, claimsKeys.lists(), claimsKeys.boards());
    },
  });
}

function patchClaim(qc: ReturnType<typeof useQueryClient>, id: string, patch: Partial<ClaimDetail>) {
  qc.setQueryData<ClaimDetail>(claimsKeys.detail(id), (c) => (c ? { ...c, ...patch } : c));
  patchLists<Claim>(qc, claimsKeys.lists(), (c) => (c.id === id ? { ...c, ...patch } : c));
}

/** Inline edits, survey, root cause, agreed amount. */
export function useUpdateClaim(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ patch, version }: { patch: ClaimUpdate; version: number }) => claimsApi.update(id, patch, { ifMatch: etagFor(version) }),
    onMutate: async ({ patch }) => {
      const snap = await snapshot(qc, claimsKeys.detail(id), claimsKeys.lists());
      patchClaim(qc, id, defined(patch) as Partial<ClaimDetail>);
      return { snap };
    },
    onError: (_e, _v, ctx) => rollback(qc, ctx?.snap),
    onSuccess: (c) => qc.setQueryData(claimsKeys.detail(id), c),
    onSettled: () => invalidate(qc, claimsKeys.lists(), claimsKeys.boards()),
  });
}

export function useArchiveClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) => claimsApi.archive(id, { ifMatch: etagFor(version) }),
    onSuccess: () => invalidate(qc, claimsKeys.all),
  });
}

/** Lodge, survey, negotiate, agree, reject, withdraw — the status moves optimistically. */
export function useTransitionClaim(id: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: ({ body, version }: { body: ClaimTransition; version: number }) => claimsApi.transition(id, body, { ifMatch: etagFor(version), idempotencyKey: idem.key() }),
    onMutate: async ({ body }) => {
      const snap = await snapshot(qc, claimsKeys.detail(id), claimsKeys.lists(), claimsKeys.boards());
      patchClaim(qc, id, { status: body.to });
      return { snap };
    },
    onError: (_e, _v, ctx) => rollback(qc, ctx?.snap),
    onSuccess: (c) => {
      idem.reset();
      qc.setQueryData(claimsKeys.detail(id), c);
    },
    onSettled: () => invalidate(qc, claimsKeys.lists(), claimsKeys.boards()),
  });
}

/** Record the settlement (owner/finance). A refund or write-off waits for a second person. */
export function useSettleClaim(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, version }: { body: SettlementInput; version: number }) => claimsApi.settle(id, body, { ifMatch: etagFor(version) }),
    onSuccess: (c) => {
      qc.setQueryData(claimsKeys.detail(id), c);
      return invalidate(qc, claimsKeys.lists(), claimsKeys.boards());
    },
  });
}

/** Approve or reject a pending payout (someone other than the proposer). */
export function useDecideSettlement(id: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: ({ body, version }: { body: SettlementDecision; version: number }) => claimsApi.decideSettlement(id, body, { ifMatch: etagFor(version), idempotencyKey: idem.key() }),
    onSuccess: (c) => {
      idem.reset();
      qc.setQueryData(claimsKeys.detail(id), c);
      return invalidate(qc, claimsKeys.lists(), claimsKeys.boards());
    },
  });
}

export function useAddRecovery(id: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: RecoveryInput) => claimsApi.addRecovery(id, body, { idempotencyKey: idem.key() }),
    onSuccess: (c) => {
      idem.reset();
      qc.setQueryData(claimsKeys.detail(id), c);
      return invalidate(qc, claimsKeys.lists());
    },
  });
}

export function useAddEvidence(id: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: EvidenceInput) => claimsApi.addEvidence(id, body, { idempotencyKey: idem.key() }),
    onSuccess: (c) => {
      idem.reset();
      qc.setQueryData(claimsKeys.detail(id), c);
      return invalidate(qc, claimsKeys.lists());
    },
  });
}

/** Remove a draft's evidence; disappears optimistically. */
export function useRemoveEvidence(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (evidenceId: string) => claimsApi.removeEvidence(id, evidenceId),
    onMutate: async (evidenceId) => {
      const snap = await snapshot(qc, claimsKeys.detail(id));
      qc.setQueryData<ClaimDetail>(claimsKeys.detail(id), (c) => (c ? { ...c, evidence: c.evidence.filter((e) => e.id !== evidenceId), evidence_count: c.evidence_count - 1 } : c));
      return { snap };
    },
    onError: (_e, _v, ctx) => rollback(qc, ctx?.snap),
    onSuccess: (c) => qc.setQueryData(claimsKeys.detail(id), c),
    onSettled: () => invalidate(qc, claimsKeys.lists()),
  });
}
