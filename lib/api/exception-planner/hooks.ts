"use client";

/**
 * Exception planner hooks: the cross-shipment planner page and a shipment's recovery plans.
 *
 *   const list = useExceptions({ status: "open" });       list.items, list.loadMore()
 *   const ex = useException(shipmentId, exceptionId);       ex.options (views with the recommendation)
 *   const choose = useChooseOption(shipmentId);             choose.mutate({ exception, option: "next_sailing" })
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { etagOf } from "@/lib/api/core/etag";
import { opKey } from "@/lib/api/core/ops";
import { useIdempotencyKey } from "@/lib/api/core/mutations";
import { useCursorList } from "@/lib/api/core/pagination";
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import { exceptionPlannerApi, type ExceptionListQuery } from "./api";
import { toOptionViews } from "./logic";
import type { ExceptionListItem, ExceptionPage, ExceptionPlanRequest, RecoveryOptionKey, ShipmentException } from "./types";

export const exceptionKeys = {
  all: ["exceptions"] as const,
  list: (q: ExceptionListQuery) => ["exceptions", "list", { status: q.status ?? null }] as const,
  forShipment: (shipment_id: string) => opKey("list_exceptions", { path: { shipment_id } }),
  detail: (shipment_id: string, exception_id: string) => opKey("get_exception", { path: { shipment_id, exception_id } }),
};

// Plans and resolutions arrive as shipment events; the cross-shipment list is derived, so refresh it too.
registerStreamInvalidation("shipment.exception", () => [exceptionKeys.all]);

export function useExceptions(q: ExceptionListQuery = {}) {
  return useCursorList<ExceptionListItem, ExceptionPage>({
    queryKey: exceptionKeys.list(q),
    fetchPage: (cursor) => exceptionPlannerApi.all({ ...q, cursor, limit: q.limit ?? 30 }),
  });
}

export const usePlannableShipments = (enabled = true) => useQuery({ queryKey: ["exceptions", "plannable"], queryFn: () => exceptionPlannerApi.plannable(), enabled, staleTime: 60_000 });

export function useShipmentExceptions(shipmentId: string | null) {
  return useQuery({ queryKey: exceptionKeys.forShipment(shipmentId ?? ""), queryFn: () => exceptionPlannerApi.forShipment(shipmentId!), enabled: !!shipmentId });
}

export function useException(shipmentId: string | null, exceptionId: string | null) {
  const q = useQuery({
    queryKey: exceptionKeys.detail(shipmentId ?? "", exceptionId ?? ""),
    queryFn: () => exceptionPlannerApi.get(shipmentId!, exceptionId!),
    enabled: !!shipmentId && !!exceptionId,
  });
  const options = useMemo(() => (q.data ? toOptionViews(q.data) : []), [q.data]);
  return { ...q, options };
}

/** Ask the planner for recovery options (re-planning an open exception of the same kind refreshes it). */
export function usePlanException(shipmentId: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: ExceptionPlanRequest) => exceptionPlannerApi.plan(shipmentId, body, idem.key()),
    onSuccess: (e) => {
      idem.reset();
      qc.setQueryData(exceptionKeys.detail(shipmentId, e.id), e);
      return Promise.all([qc.invalidateQueries({ queryKey: ["shipments"] }), qc.invalidateQueries({ queryKey: exceptionKeys.all })]);
    },
  });
}

/**
 * Choose an option. Optimistic: the exception shows as resolved with the choice at once; a 412 (someone re-planned
 * or chose first) or 409 rolls back. The drafted messages wait in Approvals.
 */
export function useChooseOption(shipmentId: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: ({ exception, option }: { exception: Pick<ShipmentException, "id" | "version">; option: RecoveryOptionKey }) =>
      exceptionPlannerApi.choose(shipmentId, exception.id, option, etagOf(exception), idem.key()),
    onMutate: async ({ exception, option }) => {
      const key = exceptionKeys.detail(shipmentId, exception.id);
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<ShipmentException>(key);
      if (before) qc.setQueryData<ShipmentException>(key, { ...before, status: "resolved", chosen_option: option, chosen_at: new Date().toISOString() });
      return { before, key };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(ctx.key, ctx.before);
    },
    onSuccess: (e, _v, ctx) => {
      idem.reset();
      qc.setQueryData(ctx!.key, e);
    },
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: ["shipments"] }), qc.invalidateQueries({ queryKey: exceptionKeys.all }), qc.invalidateQueries({ queryKey: ["approvals"] })]),
  });
}
