"use client";

/**
 * TanStack Query hooks for customs (CUS-01…CUS-07). Declarations live under `["customs-declarations"]`, the
 * declaration types under `["customs-declaration-types"]`, the broker job under `["shipments"]` (its path is the
 * shipment's), so a shipment refresh also refreshes its customs panel.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import { useIdempotencyKey } from "@/lib/api/core/mutations";
import { useCursorList } from "@/lib/api/core/pagination";
import { invalidateAll, patchInPages, rollback, snapshot, type Snapshot } from "@/lib/api/lc/query";
import { customsApi } from "./adapter";
import { chargeTotals, statusAfterEvent } from "./logic";
import type {
  Checklist,
  ChecklistDecisionIn,
  ChecklistUpload,
  CustomsJob,
  CustomsJobUpdate,
  Declaration,
  DeclarationCreate,
  DeclarationEventIn,
  DeclarationPage,
  DeclarationQuery,
  DeclarationTypeQuery,
  DeclarationUpdate,
} from "./types";

export const DECLARATIONS_DOMAIN = ["customs-declarations"] as const;
const SHIPMENTS_DOMAIN = ["shipments"] as const;

export const customsKeys = {
  declarations: DECLARATIONS_DOMAIN,
  list: (q: DeclarationQuery = {}) => [...opKey("list_customs_declarations", { query: q }), "infinite"] as const,
  detail: (id: string) => opKey("get_customs_declaration", { path: { customs_declaration_id: id } }),
  types: (q: DeclarationTypeQuery = {}) => opKey("list_customs_declaration_types", { query: q }),
  job: (shipmentId: string) => opKey("get_customs_job", { path: { shipment_id: shipmentId } }),
};

const AFTER_DECLARATION = [DECLARATIONS_DOMAIN, SHIPMENTS_DOMAIN] as const;

/* ------------------------------------------------------------------ */
/* queries                                                             */
/* ------------------------------------------------------------------ */

/** The pack's declaration types (the form PackForm renders). Pack metadata changes rarely: cached for an hour. */
export function useDeclarationTypes(query: DeclarationTypeQuery = {}, opts: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: customsKeys.types(query), queryFn: () => customsApi.declarationTypes(query), staleTime: 60 * 60_000, enabled: opts.enabled });
}

/** One declaration type (e.g. `SHIPPING_BILL` for India, `EEI` for the US, `EXPORT_DECLARATION` for an EU member). */
export function useDeclarationType(country: string | null | undefined, code: string | null | undefined) {
  const types = useDeclarationTypes({ country: country ?? undefined }, { enabled: !!country && !!code });
  return { ...types, data: types.data?.find((t) => t.code === code) ?? null };
}

/** CUS-01 register (cursor pages); `shipment_id` for a shipment's declarations. */
export function useCustomsDeclarations(query: DeclarationQuery = {}, opts: { enabled?: boolean } = {}) {
  return useCursorList<Declaration, DeclarationPage>({
    queryKey: customsKeys.list(query),
    fetchPage: (cursor) => customsApi.list({ ...query, cursor }),
    enabled: opts.enabled,
  });
}

export function useCustomsDeclaration(id: string | null | undefined) {
  return useQuery({ queryKey: customsKeys.detail(id ?? ""), queryFn: () => customsApi.get(id as string), enabled: !!id });
}

/** CUS-02 the shipment's customs broker job. */
export function useCustomsJob(shipmentId: string | null | undefined) {
  return useQuery({ queryKey: customsKeys.job(shipmentId ?? ""), queryFn: () => customsApi.job(shipmentId as string), enabled: !!shipmentId });
}

/* ------------------------------------------------------------------ */
/* declarations                                                        */
/* ------------------------------------------------------------------ */

/** CUS-04/06/07 record a declaration. A 422 carries every issue (`issuesFromError(err)`). */
export function useCreateDeclaration() {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: DeclarationCreate) => customsApi.create(body, { idempotencyKey: idem.key() }),
    onSuccess: async (d) => {
      idem.reset();
      client.setQueryData(customsKeys.detail(d.id), d);
      await invalidateAll(client, AFTER_DECLARATION);
    },
  });
}

/** Edit (PATCH with If-Match). Optimistic on the record and its register row; rolls back on 412/422. */
export function useUpdateDeclaration(id: string) {
  const client = useQueryClient();
  return useMutation<Declaration, Error, { body: DeclarationUpdate; version: number }, Snapshot>({
    mutationFn: ({ body, version }) => customsApi.update(id, body, version),
    onMutate: async ({ body }) => {
      const snap = await snapshot(client, [customsKeys.detail(id), DECLARATIONS_DOMAIN]);
      const { data, lines: _l, ...simple } = body;
      void _l;
      const patch = (d: Declaration): Declaration => {
        const merged = { ...d.data };
        for (const [k, v] of Object.entries(data ?? {})) {
          if (v === null) delete merged[k];
          else merged[k] = v;
        }
        return { ...d, ...(simple as Partial<Declaration>), data: merged };
      };
      client.setQueryData<Declaration>(customsKeys.detail(id), (d) => (d ? patch(d) : d));
      patchInPages<Declaration>(client, DECLARATIONS_DOMAIN, id, patch);
      return snap;
    },
    onError: (_e, _v, snap) => rollback(client, snap),
    onSuccess: (d) => client.setQueryData(customsKeys.detail(id), d),
    onSettled: () => invalidateAll(client, AFTER_DECLARATION),
  });
}

/** CUS-05 record LEO / EGM / out of charge / an amendment. Optimistic status from the event's effect. */
export function useAddDeclarationEvent(id: string) {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation<Declaration, Error, DeclarationEventIn & { effect?: "cleared" | "exited" | "amended" }, Snapshot>({
    mutationFn: ({ kind, date, ref, note }) => customsApi.addEvent(id, { kind, date, ref, note }, { idempotencyKey: idem.key() }),
    onMutate: async ({ effect, date, ref }) => {
      const snap = await snapshot(client, [customsKeys.detail(id)]);
      if (effect) {
        client.setQueryData<Declaration>(customsKeys.detail(id), (d) =>
          d ? { ...d, status: statusAfterEvent(d.status, effect), cleared_on: effect === "cleared" ? date : d.cleared_on, exited_on: effect === "exited" ? date : d.exited_on, exit_ref: effect === "exited" ? (ref ?? null) : d.exit_ref } : d,
        );
      }
      return snap;
    },
    onError: (_e, _v, snap) => rollback(client, snap),
    onSuccess: (d) => {
      idem.reset();
      client.setQueryData(customsKeys.detail(id), d);
    },
    onSettled: () => invalidateAll(client, AFTER_DECLARATION),
  });
}

/** Cancel before clearance (a reason). Optimistic. */
export function useCancelDeclaration(id: string) {
  const client = useQueryClient();
  return useMutation<Declaration, Error, { reason: string; version: number }, Snapshot>({
    mutationFn: ({ reason, version }) => customsApi.cancel(id, reason, version),
    onMutate: async ({ reason }) => {
      const snap = await snapshot(client, [customsKeys.detail(id), DECLARATIONS_DOMAIN]);
      const patch = (d: Declaration): Declaration => ({ ...d, status: "cancelled", cancel_reason: reason });
      client.setQueryData<Declaration>(customsKeys.detail(id), (d) => (d ? patch(d) : d));
      patchInPages<Declaration>(client, DECLARATIONS_DOMAIN, id, patch);
      return snap;
    },
    onError: (_e, _v, snap) => rollback(client, snap),
    onSettled: () => invalidateAll(client, AFTER_DECLARATION),
  });
}

/* ------------------------------------------------------------------ */
/* broker job and checklist                                            */
/* ------------------------------------------------------------------ */

/** CUS-02 save the panel (PUT replaces the job; version 0 the first time). Optimistic, totals recomputed. */
export function useSaveCustomsJob(shipmentId: string) {
  const client = useQueryClient();
  return useMutation<CustomsJob, Error, { body: CustomsJobUpdate; version: number }, Snapshot>({
    mutationFn: ({ body, version }) => customsApi.saveJob(shipmentId, body, version),
    onMutate: async ({ body }) => {
      const snap = await snapshot(client, [customsKeys.job(shipmentId)]);
      client.setQueryData<CustomsJob>(customsKeys.job(shipmentId), (j) => {
        if (!j) return j;
        const charges = (body.charges ?? []).map((c) => ({ description: c.description, currency: c.currency, amount: String(c.amount), tax_amount: c.tax_amount === null || c.tax_amount === undefined ? null : String(c.tax_amount), invoice_ref: c.invoice_ref ?? null }));
        return {
          ...j,
          exists: true,
          broker_id: body.broker_id ?? null,
          broker_job_ref: body.broker_job_ref ?? null,
          notes: body.notes ?? null,
          charges,
          charge_totals: chargeTotals(charges),
          documents_sent: (body.documents_sent ?? []).map((d) => ({ document_id: d.document_id, sent_on: d.sent_on, via: d.via ?? "email", note: d.note ?? null, file_name: j.documents_sent.find((x) => x.document_id === d.document_id)?.file_name ?? null })),
        };
      });
      return snap;
    },
    onError: (_e, _v, snap) => rollback(client, snap),
    onSuccess: (j) => client.setQueryData(customsKeys.job(shipmentId), j),
    onSettled: () => invalidateAll(client, [customsKeys.job(shipmentId)]),
  });
}

/** CUS-03 a new checklist version (a file, or a document we hold). */
export function useAddCustomsChecklist(shipmentId: string) {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (upload: ChecklistUpload) => customsApi.addChecklist(shipmentId, upload, { idempotencyKey: idem.key() }),
    onSuccess: async () => {
      idem.reset();
      await invalidateAll(client, [customsKeys.job(shipmentId), ["documents"]]);
    },
  });
}

/** CUS-03 approve, or return with corrections. Optimistic status on the version. */
export function useDecideCustomsChecklist(shipmentId: string) {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation<Checklist, Error, { versionNo: number; body: ChecklistDecisionIn }, Snapshot>({
    mutationFn: ({ versionNo, body }) => customsApi.decideChecklist(shipmentId, versionNo, body, { idempotencyKey: idem.key() }),
    onMutate: async ({ versionNo, body }) => {
      const snap = await snapshot(client, [customsKeys.job(shipmentId)]);
      const status = body.decision === "approve" ? "approved" : "returned";
      client.setQueryData<CustomsJob>(customsKeys.job(shipmentId), (j) =>
        j ? { ...j, checklist_status: status, checklists: j.checklists.map((c) => (c.version_no === versionNo ? { ...c, status, decision_note: body.note ?? null } : c)) } : j,
      );
      return snap;
    },
    onError: (_e, _v, snap) => rollback(client, snap),
    onSuccess: () => idem.reset(),
    onSettled: () => invalidateAll(client, [customsKeys.job(shipmentId)]),
  });
}
