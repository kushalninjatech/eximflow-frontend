"use client";

import { useQuery } from "@tanstack/react-query";
import { etagFor } from "@/lib/api/core/etag";
import { opKey } from "@/lib/api/core/ops";
import { useCursorList } from "@/lib/api/core/pagination";
import { ALL } from "@/lib/api/setup/adapter";
import { mapListData, prependTo, removeFrom, useSetupMutation } from "@/lib/api/setup/query";
import type { FxRatePage, FxRateQuery } from "./api";
import { fxRatesApi } from "./index";
import { normaliseRate, type FxRate, type FxRateCreate, type FxRateUpdate } from "./logic";

export const fxRateKeys = {
  all: ["fx-rates"] as const,
  list: (query: FxRateQuery = {}) => [...opKey("list_fx_rates", { query }), "infinite"] as const,
  recent: (query: FxRateQuery = {}) => opKey("list_fx_rates", { query: { limit: ALL, ...query } }),
};

/** FX-01 list: newest first, filtered by pair, cursor-paged. */
export function useFxRateList(query: FxRateQuery = {}) {
  return useCursorList<FxRate, FxRatePage>({ queryKey: fxRateKeys.list(query), fetchPage: (cursor) => fxRatesApi().list({ ...query, cursor }) });
}

/** Up to 200 recent rates for lookups (`findRate`, conversions on money screens). */
export function useRecentFxRates(query: FxRateQuery = {}) {
  return useQuery({ queryKey: fxRateKeys.recent(query), queryFn: () => fxRatesApi().list({ limit: ALL, ...query }), select: (p) => p.items });
}

export function useRecordFxRate() {
  return useSetupMutation({
    mutationFn: (body: FxRateCreate) => fxRatesApi().record(body),
    optimistic: [
      {
        key: fxRateKeys.all,
        update: (old, body) => prependTo<FxRate>(old, { id: `pending-${body.base}${body.quote}${body.rate_date}`, base: body.base.toUpperCase(), quote: body.quote.toUpperCase(), rate: normaliseRate(body.rate), rate_date: body.rate_date, source: body.source ?? "manual", created_at: new Date().toISOString(), archived_at: null, version: 1 }),
      },
    ],
    invalidate: () => [fxRateKeys.all],
  });
}

export function useUpdateFxRate() {
  return useSetupMutation({
    mutationFn: ({ rate, patch }: { rate: FxRate; patch: FxRateUpdate }) => fxRatesApi().update(rate.id, patch, etagFor(rate.version ?? 1)),
    optimistic: [{ key: fxRateKeys.all, update: (old, { rate, patch }) => mapListData<FxRate>(old, (items) => items.map((r) => (r.id === rate.id ? { ...r, rate: patch.rate != null ? normaliseRate(patch.rate) : r.rate, rate_date: patch.rate_date ?? r.rate_date, source: patch.source ?? r.source } : r))) }],
    invalidate: () => [fxRateKeys.all],
  });
}

export function useArchiveFxRate() {
  return useSetupMutation({
    mutationFn: (rate: FxRate) => fxRatesApi().archive(rate.id, etagFor(rate.version ?? 1)),
    optimistic: [{ key: fxRateKeys.all, update: (old, r) => removeFrom<FxRate>(old, r.id) }],
    invalidate: () => [fxRateKeys.all],
  });
}
