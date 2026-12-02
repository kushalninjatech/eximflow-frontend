"use client";

/** TanStack Query hooks for bank submissions (BNK-01…BNK-05, LC-03f). `["bank-submissions"]` refreshes them all. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import { useIdempotencyKey } from "@/lib/api/core/mutations";
import { useCursorList } from "@/lib/api/core/pagination";
import { invalidateAll, patchInPages, rollback, snapshot, type Snapshot } from "@/lib/api/lc/query";
import { bankSubmissionsApi } from "./adapter";
import type {
  AcceptanceIn,
  BankDiscrepancy,
  BankFacility,
  BankFacilityCreate,
  BankFacilityUpdate,
  BankSubmission,
  BankSubmissionCreateInput,
  BankSubmissionPage,
  BankSubmissionQuery,
  BankSubmissionUpdate,
  DiscrepancyCreate,
  DiscrepancyUpdate,
  DrawdownCreate,
  SubmissionTransitionIn,
} from "./types";

export const BANK_DOMAIN = ["bank-submissions"] as const;
export const FACILITY_DOMAIN = ["bank-facilities"] as const;
const LC_DOMAIN = ["letters-of-credit"] as const;

export const bankKeys = {
  all: BANK_DOMAIN,
  list: (q: BankSubmissionQuery = {}) => [...opKey("list_bank_submissions", { query: q }), "infinite"] as const,
  detail: (id: string) => opKey("get_bank_submission", { path: { bank_submission_id: id } }),
  facilities: (includeArchived = false) => [...FACILITY_DOMAIN, "list", { includeArchived }] as const,
  facility: (id: string) => [...FACILITY_DOMAIN, "detail", id] as const,
};

/** Writes to a bill under an LC change the LC's utilisation and moves, so both domains refresh. */
const AFTER_WRITE = [BANK_DOMAIN, LC_DOMAIN, ["shipments"]] as const;

/* ------------------------------------------------------------------ */
/* queries                                                             */
/* ------------------------------------------------------------------ */

/** BNK-01 register, LC-03f (`lc_id`), a shipment's bills (`shipment_id`), overdue (`overdue: true`). */
export function useBankSubmissions(query: BankSubmissionQuery = {}, opts: { enabled?: boolean } = {}) {
  return useCursorList<BankSubmission, BankSubmissionPage>({
    queryKey: bankKeys.list(query),
    fetchPage: (cursor) => bankSubmissionsApi.list({ ...query, cursor }),
    enabled: opts.enabled,
  });
}

export function useBankSubmission(id: string | null | undefined) {
  return useQuery({ queryKey: bankKeys.detail(id ?? ""), queryFn: () => bankSubmissionsApi.get(id as string), enabled: !!id });
}

/* ------------------------------------------------------------------ */
/* mutations                                                           */
/* ------------------------------------------------------------------ */

/** BNK-02 new bill (a draft). */
export function useCreateBankSubmission() {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: BankSubmissionCreateInput) => bankSubmissionsApi.create(body, { idempotencyKey: idem.key() }),
    onSuccess: async (sub) => {
      idem.reset();
      client.setQueryData(bankKeys.detail(sub.id), sub);
      await invalidateAll(client, AFTER_WRITE);
    },
  });
}

/** Edit a bill (drafts: every term; with the bank: reference, counterparty bank, notes, documents). Optimistic. */
export function useUpdateBankSubmission(id: string) {
  const client = useQueryClient();
  return useMutation<BankSubmission, Error, { body: BankSubmissionUpdate; version: number }, Snapshot>({
    mutationFn: ({ body, version }) => bankSubmissionsApi.update(id, body, version),
    onMutate: async ({ body }) => {
      const snap = await snapshot(client, [bankKeys.detail(id), BANK_DOMAIN]);
      const { shipment_ids: _s, documents: _d, ...simple } = body;
      void _s;
      void _d;
      const patch = Object.fromEntries(Object.entries(simple).map(([k, v]) => [k, typeof v === "number" && k === "amount" ? String(v) : v]));
      client.setQueryData<BankSubmission>(bankKeys.detail(id), (s) => (s ? ({ ...s, ...patch } as BankSubmission) : s));
      patchInPages<BankSubmission>(client, BANK_DOMAIN, id, (s) => ({ ...s, ...patch }) as BankSubmission);
      return snap;
    },
    onError: (_e, _v, snap) => rollback(client, snap),
    onSuccess: (s) => client.setQueryData(bankKeys.detail(id), s),
    onSettled: () => invalidateAll(client, AFTER_WRITE),
  });
}

/** submitted / forwarded / settled / refused / cancelled. Optimistic status on the record and the register row. */
export function useTransitionBankSubmission(id: string) {
  const client = useQueryClient();
  return useMutation<BankSubmission, Error, { body: SubmissionTransitionIn; version: number }, Snapshot>({
    mutationFn: ({ body, version }) => bankSubmissionsApi.transition(id, body, version),
    onMutate: async ({ body }) => {
      const snap = await snapshot(client, [bankKeys.detail(id), BANK_DOMAIN]);
      const patch = (s: BankSubmission): BankSubmission => ({ ...s, status: body.to });
      client.setQueryData<BankSubmission>(bankKeys.detail(id), (s) => (s ? patch(s) : s));
      patchInPages<BankSubmission>(client, BANK_DOMAIN, id, patch);
      return snap;
    },
    onError: (_e, _v, snap) => rollback(client, snap),
    onSuccess: (s) => client.setQueryData(bankKeys.detail(id), s),
    onSettled: () => invalidateAll(client, AFTER_WRITE),
  });
}

/** BNK-04 acceptance and maturity. */
export function useAcceptBankSubmission(id: string) {
  const client = useQueryClient();
  return useMutation<BankSubmission, Error, { body: AcceptanceIn; version: number }, Snapshot>({
    mutationFn: ({ body, version }) => bankSubmissionsApi.accept(id, body, version),
    onMutate: async ({ body }) => {
      const snap = await snapshot(client, [bankKeys.detail(id)]);
      client.setQueryData<BankSubmission>(bankKeys.detail(id), (s) => (s ? { ...s, status: "accepted", acceptance_date: body.date, maturity_date: body.maturity, acceptance_ref: body.ref ?? null } : s));
      return snap;
    },
    onError: (_e, _v, snap) => rollback(client, snap),
    onSuccess: (s) => client.setQueryData(bankKeys.detail(id), s),
    onSettled: () => invalidateAll(client, AFTER_WRITE),
  });
}

/** BNK-03 record a discrepancy. */
export function useAddBankDiscrepancy(id: string) {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: DiscrepancyCreate) => bankSubmissionsApi.addDiscrepancy(id, body, { idempotencyKey: idem.key() }),
    onSuccess: async () => {
      idem.reset();
      await invalidateAll(client, [BANK_DOMAIN]);
    },
  });
}

/** BNK-03 resolve (waiver sought, corrected, waived, refused). Optimistic on the bill's discrepancy list. */
export function useUpdateBankDiscrepancy(id: string) {
  const client = useQueryClient();
  return useMutation<BankDiscrepancy, Error, { discrepancyId: string; body: DiscrepancyUpdate; version: number }, Snapshot>({
    mutationFn: ({ discrepancyId, body, version }) => bankSubmissionsApi.updateDiscrepancy(id, discrepancyId, body, version),
    onMutate: async ({ discrepancyId, body }) => {
      const snap = await snapshot(client, [bankKeys.detail(id)]);
      client.setQueryData<BankSubmission>(bankKeys.detail(id), (s) => {
        if (!s) return s;
        const discrepancies = (s.discrepancies ?? []).map((d) => (d.id === discrepancyId ? { ...d, status: body.status ?? d.status, resolution_note: body.resolution_note ?? d.resolution_note } : d));
        return { ...s, discrepancies, open_discrepancies: discrepancies.filter((d) => d.status === "open" || d.status === "waiver_sought").length };
      });
      return snap;
    },
    onError: (_e, _v, snap) => rollback(client, snap),
    onSettled: () => invalidateAll(client, [BANK_DOMAIN]),
  });
}

/* ------------------------------------------------------------------ */
/* bank facilities (BNK-05, MOCK endpoints)                            */
/* ------------------------------------------------------------------ */

export function useBankFacilities(opts: { includeArchived?: boolean } = {}) {
  return useQuery({ queryKey: bankKeys.facilities(!!opts.includeArchived), queryFn: () => bankSubmissionsApi.facilities({ include_archived: opts.includeArchived }) });
}

export function useBankFacility(id: string | null | undefined) {
  return useQuery({ queryKey: bankKeys.facility(id ?? ""), queryFn: () => bankSubmissionsApi.facility(id as string), enabled: !!id });
}

export function useCreateBankFacility() {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: BankFacilityCreate) => bankSubmissionsApi.createFacility(body, { idempotencyKey: idem.key() }),
    onSuccess: async () => {
      idem.reset();
      await invalidateAll(client, [FACILITY_DOMAIN]);
    },
  });
}

export function useUpdateBankFacility(id: string) {
  const client = useQueryClient();
  return useMutation<BankFacility, Error, { body: BankFacilityUpdate; version: number }>({
    mutationFn: ({ body, version }) => bankSubmissionsApi.updateFacility(id, body, version),
    onSettled: () => invalidateAll(client, [FACILITY_DOMAIN]),
  });
}

export function useArchiveBankFacility() {
  const client = useQueryClient();
  return useMutation<void, Error, { id: string; version: number }>({
    mutationFn: ({ id, version }) => bankSubmissionsApi.archiveFacility(id, version),
    onSettled: () => invalidateAll(client, [FACILITY_DOMAIN]),
  });
}

export function useAddDrawdown(facilityId: string) {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: DrawdownCreate) => bankSubmissionsApi.addDrawdown(facilityId, body, { idempotencyKey: idem.key() }),
    onSuccess: async (f) => {
      idem.reset();
      client.setQueryData(bankKeys.facility(facilityId), f);
      await invalidateAll(client, [FACILITY_DOMAIN]);
    },
  });
}

export function useRepayDrawdown(facilityId: string) {
  const client = useQueryClient();
  return useMutation<BankFacility, Error, { drawdownId: string; repaidOn: string }>({
    mutationFn: ({ drawdownId, repaidOn }) => bankSubmissionsApi.repayDrawdown(facilityId, drawdownId, { repaid_on: repaidOn }),
    onSuccess: (f) => client.setQueryData(bankKeys.facility(facilityId), f),
    onSettled: () => invalidateAll(client, [FACILITY_DOMAIN]),
  });
}
